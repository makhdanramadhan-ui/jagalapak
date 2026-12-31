begin;

alter table public.toko
  add column if not exists ig_account_id text unique,
  add column if not exists cara_bayar text,
  add column if not exists qris_url text,
  add column if not exists rekening text not null default '',
  add column if not exists nama_penerima text not null default '',
  add column if not exists ongkir integer check (ongkir >= 0),
  add column if not exists wilayah_antar text not null default '';

alter table public.toko
  drop constraint if exists toko_langkah_dilewati_check,
  drop constraint if exists toko_cara_bayar_check,
  drop constraint if exists toko_tujuan_bayar_check;
alter table public.toko
  add constraint toko_langkah_dilewati_check
    check (langkah_dilewati <@ array['foto', 'bayar', 'aturan', 'coba']),
  add constraint toko_cara_bayar_check check (cara_bayar in ('di_muka', 'saat_ambil')),
  add constraint toko_tujuan_bayar_check
    check (cara_bayar is distinct from 'di_muka' or qris_url is not null or rekening ~ '[^[:space:]]');

alter table public.pelanggan drop constraint if exists pelanggan_kanal_check;
alter table public.pelanggan add constraint pelanggan_kanal_check
  check (kanal in ('whatsapp', 'instagram', 'web', 'uji'));

alter table public.pesan add column if not exists foto_url text;

alter table public.pesanan
  add column if not exists jam_ambil time,
  add column if not exists cara_terima text not null default 'ambil',
  add column if not exists alamat_antar text,
  add column if not exists ongkir integer not null default 0,
  add column if not exists diajukan_pada timestamptz;
alter table public.pesanan drop constraint if exists pesanan_cara_terima_check;
alter table public.pesanan add constraint pesanan_cara_terima_check check (
  (cara_terima = 'ambil' and alamat_antar is null and ongkir = 0)
  or (cara_terima = 'antar' and coalesce(alamat_antar, '') ~ '[^[:space:]]' and ongkir >= 0)
);

create or replace function private.cek_isi(p public.pesanan, p_pengajuan boolean) returns boolean
language plpgsql set search_path = '' as $$
declare
  baris record;
  total_item numeric := 0;
  preorder boolean := false;
begin
  for baris in
    select i.*, b.aktif, b.detail_wajib, b.toko_id
    from public.pesanan_item i join public.produk b on b.id = i.produk_id
    where i.pesanan_id = p.id order by b.id for update of b
  loop
    if baris.toko_id <> p.toko_id or (p_pengajuan and not baris.aktif) then
      raise exception 'tidak_ditemukan';
    end if;
    if p_pengajuan then perform private.cek_detail(baris.detail, baris.detail_wajib); end if;
    total_item := total_item + baris.harga_satuan::bigint * baris.jumlah;
    preorder := preorder or baris.cara_jual = 'preorder';
  end loop;
  if total_item < 1 or total_item + p.ongkir <> p.total then raise exception 'masukan_tidak_valid'; end if;
  return preorder;
end;
$$;

create table if not exists public.bukti_bayar (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references public.toko on delete restrict,
  pelanggan_id uuid not null,
  pesanan_id uuid not null,
  status text not null check (status in ('cocok', 'tidak_cocok', 'belum_dicek')),
  foto text not null check (foto ~ '[^[:space:]]'),
  sidik text not null check (length(sidik) = 64),
  nomor_referensi text,
  temuan text[] not null default '{}',
  dibuat_pada timestamptz not null default now(),
  foreign key (toko_id, pelanggan_id, pesanan_id)
    references public.pesanan(toko_id, pelanggan_id, id) on delete restrict
);
create index if not exists bukti_pesanan on public.bukti_bayar (pesanan_id, dibuat_pada desc);
create unique index if not exists bukti_satu_per_pesanan on public.bukti_bayar (pesanan_id) where status = 'cocok';
create unique index if not exists bukti_foto_sekali on public.bukti_bayar (toko_id, sidik) where status = 'cocok';
create unique index if not exists bukti_referensi_sekali on public.bukti_bayar (toko_id, nomor_referensi)
  where status = 'cocok';

create or replace function public.stok_ditahan(p_toko_id uuid) returns table (produk_id uuid, jumlah integer)
language sql stable security invoker set search_path = '' as $$
  select i.produk_id, sum(i.jumlah)::integer
  from public.pesanan p
  join public.toko t on t.id = p.toko_id
  join public.pelanggan c on c.id = p.pelanggan_id
  join public.pesanan_item i on i.pesanan_id = p.id
  where p.toko_id = p_toko_id and p.status = 'menunggu' and t.cara_bayar = 'di_muka'
    and c.kanal <> 'uji' and i.cara_jual = 'siap'
    and (coalesce(p.diajukan_pada, p.dibuat_pada) > now() - interval '3 hours'
         or exists (select 1 from public.bukti_bayar b where b.pesanan_id = p.id))
  group by i.produk_id;
$$;

create or replace function private.cek_stok(p public.pesanan) returns void
language plpgsql set search_path = '' as $$
begin
  if exists (
    select 1 from public.pesanan_item i
    join public.produk b on b.id = i.produk_id
    join public.toko t on t.id = b.toko_id and t.cara_bayar = 'di_muka'
    where i.pesanan_id = p.id and i.cara_jual = 'siap'
    group by b.id
    having sum(i.jumlah) > b.stok - coalesce(
      (select d.jumlah from public.stok_ditahan(p.toko_id) d where d.produk_id = b.id), 0)
  ) then
    raise exception 'stok_kurang';
  end if;
end;
$$;

create or replace function private.jaga_pesanan() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draf' then raise exception 'status_tidak_sesuai'; end if;
    perform private.cek_tanggal(new.toko_id, new.tanggal_ambil, false);
    return new;
  end if;

  if old.status <> 'draf' or new.status <> 'draf' then
    if (new.tanggal_ambil, new.jam_ambil, new.cara_terima, new.alamat_antar, new.ongkir, new.total, new.catatan)
       is distinct from
       (old.tanggal_ambil, old.jam_ambil, old.cara_terima, old.alamat_antar, old.ongkir, old.total, old.catatan) then
      raise exception 'status_tidak_sesuai';
    end if;
  end if;
  if new.diputuskan_pada is distinct from old.diputuskan_pada
     or (new.nota_terkirim is distinct from old.nota_terkirim
         and (old.status not in ('disetujui', 'selesai') or old.nota_terkirim))
     or (old.status = 'ditolak' and new.alasan_tolak is distinct from old.alasan_tolak) then
    raise exception 'status_tidak_sesuai';
  end if;

  new.diajukan_pada := old.diajukan_pada;
  if new.status = old.status then
    if new.status = 'draf' then
      perform private.cek_tanggal(new.toko_id, new.tanggal_ambil, false);
    end if;
  elsif old.status = 'draf' and new.status = 'menunggu' then
    perform 1 from public.toko where id = new.toko_id for update;
    perform private.cek_tanggal(new.toko_id, new.tanggal_ambil, private.cek_isi(old, true));
    perform private.cek_stok(old);
    new.diajukan_pada := clock_timestamp();
  elsif old.status = 'menunggu' and new.status in ('disetujui', 'ditolak') then
    new.diputuskan_pada := clock_timestamp();
  elsif not ((old.status in ('draf', 'menunggu') and new.status = 'dibatalkan')
          or (old.status = 'disetujui' and new.status = 'selesai')) then
    raise exception 'status_tidak_sesuai';
  end if;
  return new;
end;
$$;

create or replace function public.batalkan_kedaluwarsa() returns setof uuid
language sql volatile security invoker set search_path = '' as $$
  update public.pesanan p set status = 'dibatalkan'
  from public.toko t, public.pelanggan c
  where t.id = p.toko_id and c.id = p.pelanggan_id
    and p.status = 'menunggu' and t.cara_bayar = 'di_muka' and c.kanal <> 'uji'
    and coalesce(p.diajukan_pada, p.dibuat_pada) <= now() - interval '3 hours'
    and not exists (select 1 from public.bukti_bayar b where b.pesanan_id = p.id)
  returning p.id;
$$;

create table if not exists private.pemicu (
  satu boolean primary key default true check (satu),
  kunci uuid not null default gen_random_uuid()
);
insert into private.pemicu default values on conflict do nothing;
alter table private.pemicu enable row level security;
revoke all on private.pemicu from public, anon, authenticated, service_role;
grant select on private.pemicu to service_role;
create or replace function public.pemicu_sah(p_kunci uuid) returns boolean
language sql stable security invoker set search_path = '' as $$
  select exists (select 1 from private.pemicu where kunci = p_kunci);
$$;

revoke all on function
  public.stok_ditahan(uuid), private.cek_stok(public.pesanan), public.batalkan_kedaluwarsa(), public.pemicu_sah(uuid)
from public, anon, authenticated;
grant execute on function
  public.stok_ditahan(uuid), private.cek_stok(public.pesanan), public.batalkan_kedaluwarsa(), public.pemicu_sah(uuid)
to service_role;

create table if not exists public.langganan_notifikasi (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references public.toko on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  dibuat_pada timestamptz not null default now()
);
create index if not exists langganan_toko on public.langganan_notifikasi (toko_id);

alter table public.bukti_bayar enable row level security;
alter table public.langganan_notifikasi enable row level security;
revoke all on public.bukti_bayar, public.langganan_notifikasi from public, anon, authenticated, service_role;
grant select on public.bukti_bayar to authenticated;
grant select, insert on public.bukti_bayar to service_role;
grant update (status, temuan) on public.bukti_bayar to service_role;
grant select, insert, update, delete on public.langganan_notifikasi to service_role;
drop policy if exists baca_milik_sendiri on public.bukti_bayar;
create policy baca_milik_sendiri on public.bukti_bayar for select to authenticated
using (toko_id in (select id from public.toko));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bukti', 'bukti', false, 4194304, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
drop policy if exists batasi_bukti_jagalapak on storage.objects;
create policy batasi_bukti_jagalapak on storage.objects as restrictive for all to anon, authenticated
using (bucket_id <> 'bukti') with check (bucket_id <> 'bukti');

update public.toko
set ig_account_id = '17841460508950463', ongkir = 10000, wilayah_antar = 'Kecamatan Dramaga'
where slug = 'kue-bunda';

notify pgrst, 'reload schema';
commit;
