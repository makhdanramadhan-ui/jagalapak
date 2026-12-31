begin;

alter table public.toko
  add column if not exists ig_account_id text unique,
  add column if not exists cara_bayar text,
  add column if not exists qris_url text,
  add column if not exists rekening text not null default '',
  add column if not exists nama_penerima text not null default '';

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

update public.toko set ig_account_id = '17841460508950463' where slug = 'kue-bunda';

notify pgrst, 'reload schema';
commit;
