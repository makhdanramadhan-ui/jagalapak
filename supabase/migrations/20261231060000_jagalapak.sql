-- JagaLapak, fase 2. Target: proyek Supabase kosong dengan Auth, Storage dan Realtime.
begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;

create table public.toko (
  id uuid primary key default gen_random_uuid(),
  pemilik_id uuid not null unique references auth.users(id) on delete restrict,
  nama text check (nama ~ '[^[:space:]]'),
  slug text unique check (slug ~ '[^[:space:]]'),
  deskripsi text not null default '',
  alamat text not null default '',
  jam_buka text not null default '',
  gaya_bahasa text not null default 'santai' check (gaya_bahasa in ('santai', 'sopan')),
  warna text not null default 'cokelat' check (warna in ('cokelat', 'merah', 'hijau', 'biru')),
  minimal_hari_pesan integer check (minimal_hari_pesan >= 0),
  kapasitas_harian integer check (kapasitas_harian > 0),
  status text not null default 'persiapan' check (status in ('persiapan', 'aktif')),
  langkah_dilewati text[] not null default '{}' check (langkah_dilewati <@ array['foto', 'aturan', 'coba']),
  wa_phone_number_id text unique,
  nomor_whatsapp text,
  check (status <> 'aktif' or (nama is not null and slug is not null and minimal_hari_pesan is not null))
);

create table public.pengetahuan (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references public.toko on delete restrict,
  topik text not null check (topik ~ '[^[:space:]]'),
  isi text not null check (isi ~ '[^[:space:]]'),
  unique (toko_id, topik)
);
create unique index pengetahuan_topik_tanpa_kapital on public.pengetahuan (toko_id, lower(topik));

create table public.produk (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references public.toko on delete restrict,
  nama text not null check (nama ~ '[^[:space:]]'),
  deskripsi text not null default '',
  harga integer not null check (harga > 0),
  cara_jual text not null check (cara_jual in ('siap', 'preorder')),
  stok integer not null default 0 check (stok >= 0),
  detail_wajib text[] not null default '{}' check (array_position(detail_wajib, null) is null),
  foto_url text,
  aktif boolean not null default true
);

create table public.pelanggan (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references public.toko on delete restrict,
  kanal text not null check (kanal in ('whatsapp', 'web', 'uji')),
  id_kanal text not null check (id_kanal ~ '[^[:space:]]'),
  nama text,
  perlu_dibalas boolean not null default false,
  unique (toko_id, kanal, id_kanal),
  unique (toko_id, id)
);

create table public.pesan (
  id uuid primary key default gen_random_uuid(),
  pelanggan_id uuid not null references public.pelanggan on delete restrict,
  arah text not null check (arah in ('masuk', 'keluar')),
  isi text not null,
  wa_message_id text unique,
  status_kirim text not null check (status_kirim in ('diterima', 'terkirim', 'gagal')),
  dibuat_pada timestamptz not null default now()
);

create sequence private.nomor_pesanan;
create function private.kode_pesanan() returns text
language sql volatile set search_path = '' as $$
  select 'JL-' || lpad(n, greatest(length(n), 4), '0')
  from (select nextval('private.nomor_pesanan')::text as n) nomor;
$$;

create table public.pesanan (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references public.toko on delete restrict,
  kode text not null unique default private.kode_pesanan() check (kode ~ '^JL-[0-9]{4,}$'),
  pelanggan_id uuid not null,
  status text not null default 'draf'
    check (status in ('draf', 'menunggu', 'disetujui', 'ditolak', 'selesai', 'dibatalkan')),
  tanggal_ambil date not null check (isfinite(tanggal_ambil)),
  total integer not null check (total >= 0),
  catatan text,
  alasan_tolak text,
  token_nota text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
    check (length(token_nota) >= 32),
  nota_terkirim boolean not null default false,
  dibuat_pada timestamptz not null default now(),
  diputuskan_pada timestamptz,
  foreign key (toko_id, pelanggan_id) references public.pelanggan(toko_id, id) on delete restrict,
  unique (toko_id, pelanggan_id, id),
  check ((status = 'ditolak') = (alasan_tolak is not null)),
  check (alasan_tolak ~ '[^[:space:]]'),
  check ((status in ('disetujui', 'ditolak', 'selesai')) = (diputuskan_pada is not null)),
  check (not nota_terkirim or status in ('disetujui', 'selesai'))
);

create table public.pesanan_item (
  id uuid primary key default gen_random_uuid(),
  pesanan_id uuid not null references public.pesanan on delete restrict,
  produk_id uuid not null references public.produk on delete restrict,
  nama_produk text not null,
  harga_satuan integer not null check (harga_satuan > 0),
  cara_jual text not null check (cara_jual in ('siap', 'preorder')),
  jumlah integer not null check (jumlah > 0),
  detail jsonb not null default '{}' check (jsonb_typeof(detail) = 'object')
);

create table public.tanggal_tutup (
  toko_id uuid not null references public.toko on delete restrict,
  tanggal date not null check (isfinite(tanggal)),
  alasan text,
  primary key (toko_id, tanggal)
);

create table public.pesan_pendamping (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references public.toko on delete restrict,
  dari text not null check (dari in ('penjual', 'agen')),
  isi text not null,
  pilihan text[] not null default '{}' check (cardinality(pilihan) <= 4),
  tersimpan text[] not null default '{}',
  dibuat_pada timestamptz not null default now()
);

create table public.jejak_agen (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references public.toko on delete restrict,
  agen text not null check (agen in ('toko', 'pendamping')),
  pelanggan_id uuid,
  pesanan_id uuid,
  alat text not null,
  masukan jsonb not null,
  hasil jsonb not null,
  durasi_ms integer not null check (durasi_ms >= 0),
  dibuat_pada timestamptz not null default now(),
  foreign key (toko_id, pelanggan_id) references public.pelanggan(toko_id, id) on delete restrict,
  foreign key (toko_id, pelanggan_id, pesanan_id)
    references public.pesanan(toko_id, pelanggan_id, id) on delete restrict,
  check ((agen = 'pendamping' and pelanggan_id is null and pesanan_id is null)
      or (agen = 'toko' and pelanggan_id is not null))
);

create unique index satu_draf on public.pesanan (pelanggan_id) where status = 'draf';
create index riwayat_pesanan on public.pesanan (pelanggan_id, dibuat_pada desc, id);
create index dashboard_pesanan on public.pesanan (toko_id, status, dibuat_pada desc);
create index kapasitas_pesanan on public.pesanan (toko_id, tanggal_ambil)
  where status in ('disetujui', 'selesai');
create index ringkasan_pesanan on public.pesanan (toko_id, diputuskan_pada)
  where status in ('disetujui', 'selesai');
create index item_pesanan on public.pesanan_item (pesanan_id, cara_jual);
create index item_produk on public.pesanan_item (produk_id);
create index produk_aktif on public.produk (toko_id, nama) where aktif;
create index antrean_pelanggan on public.pelanggan (toko_id, id) where perlu_dibalas;
create index riwayat_pesan on public.pesan (pelanggan_id, dibuat_pada desc, id);
create index riwayat_pendamping on public.pesan_pendamping (toko_id, dibuat_pada desc, id);
create index jejak_pesanan on public.jejak_agen (toko_id, pesanan_id, dibuat_pada);
create index jejak_pelanggan on public.jejak_agen (toko_id, pelanggan_id, dibuat_pada);

-- Pendaftaran tidak memerlukan izin INSERT dari browser atau dari peran Auth.
create function private.buat_toko() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.toko (pemilik_id) values (new.id);
  return new;
end;
$$;
create trigger buat_toko after insert on auth.users
for each row execute function private.buat_toko();

create function private.jaga_identitas() returns trigger
language plpgsql set search_path = '' as $$
declare
  kolom text;
begin
  foreach kolom in array tg_argv loop
    if to_jsonb(old) -> kolom is distinct from to_jsonb(new) -> kolom then
      raise exception 'masukan_tidak_valid';
    end if;
  end loop;
  return new;
end;
$$;

create trigger identitas before update on public.toko
for each row execute function private.jaga_identitas('id', 'pemilik_id');
create trigger identitas before update on public.pengetahuan
for each row execute function private.jaga_identitas('id', 'toko_id');
create trigger identitas before update on public.produk
for each row execute function private.jaga_identitas('id', 'toko_id');
create trigger identitas before update on public.pelanggan
for each row execute function private.jaga_identitas('id', 'toko_id', 'kanal', 'id_kanal');
create trigger identitas before update on public.pesan
for each row execute function private.jaga_identitas('id', 'pelanggan_id', 'wa_message_id', 'dibuat_pada');
create trigger identitas before update on public.pesanan
for each row execute function private.jaga_identitas('id', 'toko_id', 'pelanggan_id', 'kode', 'token_nota', 'dibuat_pada');
create trigger identitas before update on public.pesanan_item
for each row execute function private.jaga_identitas('id', 'pesanan_id');
create trigger identitas before update on public.tanggal_tutup
for each row execute function private.jaga_identitas('toko_id', 'tanggal');
create trigger identitas before update on public.pesan_pendamping
for each row execute function private.jaga_identitas('id', 'toko_id');
create trigger identitas before update on public.jejak_agen
for each row execute function private.jaga_identitas('id', 'toko_id', 'pelanggan_id', 'pesanan_id');

create function private.jaga_toko() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status = 'aktif' and (new.status <> 'aktif' or new.slug is distinct from old.slug) then
    raise exception 'status_tidak_sesuai';
  end if;
  if old.status = 'persiapan' and new.status = 'aktif' and (
    new.nama is null or new.slug is null or new.minimal_hari_pesan is null
    or not exists (select 1 from public.produk where toko_id = old.id and aktif)
  ) then
    raise exception 'persiapan_belum_lengkap';
  end if;
  return new;
end;
$$;
create trigger jaga_toko before update on public.toko
for each row execute function private.jaga_toko();

create function private.kunci_toko_produk() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform 1 from public.toko where id = new.toko_id for update;
  return new;
end;
$$;
create trigger kunci_toko before insert or update of aktif on public.produk
for each row execute function private.kunci_toko_produk();

create function private.rapikan_topik() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.topik := btrim(new.topik);
  select coalesce((
    select topik from public.pengetahuan
    where toko_id = new.toko_id and lower(topik) = lower(new.topik)
  ), new.topik) into new.topik;
  return new;
end;
$$;
create trigger rapikan_topik before insert or update of topik on public.pengetahuan
for each row execute function private.rapikan_topik();

-- Perhitungan kapasitas memakai EXISTS agar dua item preorder hanya memakai satu slot.
create function private.cek_kapasitas(p_toko uuid, p_tanggal date, p_batas integer)
returns void language plpgsql volatile set search_path = '' as $$
begin
  if p_batas is not null and (
    select count(*) from public.pesanan p
    join public.pelanggan c on c.id = p.pelanggan_id and c.toko_id = p.toko_id
    where p.toko_id = p_toko and p.tanggal_ambil = p_tanggal
      and p.status in ('disetujui', 'selesai') and c.kanal <> 'uji'
      and exists (select 1 from public.pesanan_item i where i.pesanan_id = p.id and i.cara_jual = 'preorder')
  ) >= p_batas then
    raise exception 'tanggal_penuh';
  end if;
end;
$$;

create function private.cek_tanggal(p_toko uuid, p_tanggal date, p_preorder boolean)
returns void language plpgsql set search_path = '' as $$
declare
  hari_ini date := (statement_timestamp() at time zone 'Asia/Jakarta')::date;
  toko public.toko;
begin
  if p_tanggal is null or not isfinite(p_tanggal) or p_tanggal < hari_ini then
    raise exception 'tanggal_terlalu_dekat';
  end if;
  if exists (select 1 from public.tanggal_tutup where toko_id = p_toko and tanggal = p_tanggal) then
    raise exception 'tanggal_tutup';
  end if;
  if p_preorder then
    select * into strict toko from public.toko where id = p_toko;
    if toko.minimal_hari_pesan is null or p_tanggal - hari_ini < toko.minimal_hari_pesan then
      raise exception 'tanggal_terlalu_dekat';
    end if;
    perform private.cek_kapasitas(p_toko, p_tanggal, toko.kapasitas_harian);
  end if;
end;
$$;

create function private.cek_detail(p_detail jsonb, p_wajib text[]) returns void
language plpgsql set search_path = '' as $$
begin
  if jsonb_typeof(p_detail) is distinct from 'object' then
    raise exception 'masukan_tidak_valid';
  end if;
  if exists (select 1 from jsonb_each(p_detail) where jsonb_typeof(value) <> 'string')
     or exists (
       select 1 from unnest(p_wajib) k where coalesce(p_detail ->> k, '') !~ '[^[:space:]]'
     ) then
    raise exception 'masukan_tidak_valid';
  end if;
end;
$$;

create function private.jaga_item() returns trigger
language plpgsql set search_path = '' as $$
declare
  induk public.pesanan;
  barang public.produk;
begin
  select * into induk from public.pesanan
  where id = case when tg_op = 'DELETE' then old.pesanan_id else new.pesanan_id end for update;
  if not found then raise exception 'tidak_ditemukan'; end if;
  if induk.status <> 'draf' then raise exception 'status_tidak_sesuai'; end if;
  if tg_op = 'DELETE' then return old; end if;

  select * into barang from public.produk
  where id = new.produk_id and toko_id = induk.toko_id and aktif for share;
  if not found then raise exception 'tidak_ditemukan'; end if;
  perform private.cek_detail(new.detail, barang.detail_wajib);
  perform private.cek_tanggal(induk.toko_id, induk.tanggal_ambil, barang.cara_jual = 'preorder');
  new.nama_produk := barang.nama;
  new.harga_satuan := barang.harga;
  new.cara_jual := barang.cara_jual;
  if new.jumlah::bigint * barang.harga > 2147483647 then raise exception 'masukan_tidak_valid'; end if;
  return new;
end;
$$;
create trigger jaga_item before insert or update or delete on public.pesanan_item
for each row execute function private.jaga_item();

-- Pada pengajuan, detail diperiksa lagi tetapi harga tetap mengikuti salinan draf.
create function private.cek_isi(p public.pesanan, p_pengajuan boolean) returns boolean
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
  if total_item < 1 or total_item <> p.total then raise exception 'masukan_tidak_valid'; end if;
  return preorder;
end;
$$;

-- Juga berlaku jika server menulis status langsung. Semua efek ikut transaksi perubahan status.
create function private.proses_persetujuan() returns trigger
language plpgsql set search_path = '' as $$
declare
  p public.pesanan := old;
  batas integer;
  uji boolean;
  preorder boolean;
begin
  select kapasitas_harian into strict batas from public.toko where id = p.toko_id for update;
  select kanal = 'uji' into strict uji from public.pelanggan
  where toko_id = p.toko_id and id = p.pelanggan_id;
  preorder := private.cek_isi(p, false);
  if exists (
    select 1 from public.pesanan_item i join public.produk b on b.id = i.produk_id
    where i.pesanan_id = p.id and i.cara_jual = 'siap' and b.toko_id = p.toko_id
    group by b.id having sum(i.jumlah) > b.stok
  ) then raise exception 'stok_kurang'; end if;
  if preorder then perform private.cek_kapasitas(p.toko_id, p.tanggal_ambil, batas); end if;
  if not uji then
    update public.produk b set stok = b.stok - x.jumlah
    from (
      select produk_id, sum(jumlah) as jumlah from public.pesanan_item
      where pesanan_id = p.id and cara_jual = 'siap' group by produk_id
    ) x where b.toko_id = p.toko_id and b.id = x.produk_id;
  end if;
  return new;
end;
$$;

create function private.jaga_pesanan() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draf' then raise exception 'status_tidak_sesuai'; end if;
    perform private.cek_tanggal(new.toko_id, new.tanggal_ambil, false);
    return new;
  end if;

  if old.status <> 'draf' or new.status <> 'draf' then
    if (new.tanggal_ambil, new.total, new.catatan) is distinct from
       (old.tanggal_ambil, old.total, old.catatan) then
      raise exception 'status_tidak_sesuai';
    end if;
  end if;
  if new.diputuskan_pada is distinct from old.diputuskan_pada
     or (new.nota_terkirim is distinct from old.nota_terkirim
         and (old.status not in ('disetujui', 'selesai') or old.nota_terkirim))
     or (old.status = 'ditolak' and new.alasan_tolak is distinct from old.alasan_tolak) then
    raise exception 'status_tidak_sesuai';
  end if;

  if new.status = old.status then
    if new.status = 'draf' then
      perform private.cek_tanggal(new.toko_id, new.tanggal_ambil, false);
    end if;
  elsif old.status = 'draf' and new.status = 'menunggu' then
    perform private.cek_tanggal(new.toko_id, new.tanggal_ambil, private.cek_isi(old, true));
  elsif old.status = 'menunggu' and new.status in ('disetujui', 'ditolak') then
    new.diputuskan_pada := clock_timestamp();
  elsif not ((old.status in ('draf', 'menunggu') and new.status = 'dibatalkan')
          or (old.status = 'disetujui' and new.status = 'selesai')) then
    raise exception 'status_tidak_sesuai';
  end if;
  return new;
end;
$$;
create trigger jaga_pesanan before insert or update on public.pesanan
for each row execute function private.jaga_pesanan();
create trigger proses_persetujuan before update of status on public.pesanan
for each row when (old.status = 'menunggu' and new.status = 'disetujui')
execute function private.proses_persetujuan();

create function public.setujui_pesanan(p_toko_id uuid, p_pesanan_id uuid) returns uuid
language plpgsql volatile security invoker set search_path = '' as $$
declare
  keadaan text;
begin
  -- READ COMMITTED: baca kapasitas dalam perintah baru setelah kunci toko didapat.
  perform 1 from public.toko where id = p_toko_id for update;
  if not found then raise exception 'tidak_ditemukan'; end if;
  select status into keadaan from public.pesanan
  where toko_id = p_toko_id and id = p_pesanan_id for update;
  if not found then raise exception 'tidak_ditemukan'; end if;
  if keadaan <> 'menunggu' then raise exception 'status_tidak_sesuai'; end if;

  update public.pesanan set status = 'disetujui'
  where toko_id = p_toko_id and id = p_pesanan_id;
  return p_pesanan_id;
end;
$$;

-- Sambungan internal untuk penggantian draf atomik. Belum diekspos sebagai RPC publik.
create function private.simpan_draf(
  p_toko_id uuid, p_pelanggan_id uuid, p_tanggal_ambil date, p_catatan text, p_item jsonb
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  draf uuid;
  nilai numeric;
  banyak bigint;
begin
  if jsonb_typeof(p_item) is distinct from 'array' then raise exception 'masukan_tidak_valid'; end if;
  if jsonb_array_length(p_item) = 0 then raise exception 'masukan_tidak_valid'; end if;
  perform 1 from public.toko where id = p_toko_id for update;
  if not found then raise exception 'tidak_ditemukan'; end if;
  perform 1 from public.pelanggan where id = p_pelanggan_id and toko_id = p_toko_id for update;
  if not found then raise exception 'tidak_ditemukan'; end if;
  select id into draf from public.pesanan
  where toko_id = p_toko_id and pelanggan_id = p_pelanggan_id and status = 'draf' for update;

  perform 1 from public.produk b
  where b.toko_id = p_toko_id and b.id in (
    select produk_id from jsonb_to_recordset(p_item) as i(produk_id uuid)
  ) order by b.id for update;

  select count(*), sum(b.harga::bigint * i.jumlah) into banyak, nilai
  from jsonb_to_recordset(p_item) as i(produk_id uuid, jumlah integer)
  join public.produk b on b.id = i.produk_id and b.toko_id = p_toko_id and b.aktif
  where i.jumlah > 0;
  if banyak <> jsonb_array_length(p_item) or nilai not between 1 and 2147483647 then
    raise exception 'masukan_tidak_valid';
  end if;
  if draf is null then
    insert into public.pesanan(toko_id, pelanggan_id, tanggal_ambil, catatan, total)
    values (p_toko_id, p_pelanggan_id, p_tanggal_ambil, p_catatan, nilai) returning id into draf;
  else
    update public.pesanan set tanggal_ambil = p_tanggal_ambil, catatan = p_catatan, total = nilai
    where id = draf and toko_id = p_toko_id;
    delete from public.pesanan_item where pesanan_id = draf;
  end if;
  insert into public.pesanan_item(pesanan_id, produk_id, jumlah, detail)
  select draf, produk_id, jumlah, coalesce(detail, '{}')
  from jsonb_to_recordset(p_item) as i(produk_id uuid, jumlah integer, detail jsonb);
  return draf;
end;
$$;

create table private.kuota (
  kunci text not null,
  jendela_detik integer not null check (jendela_detik > 0),
  mulai timestamptz not null,
  jumlah integer not null check (jumlah > 0),
  primary key (kunci, jendela_detik)
);
alter table private.kuota enable row level security;
revoke all on private.kuota from public, anon, authenticated, service_role;
grant select, insert, update on private.kuota to service_role;

create function public.pakai_kuota(p_kunci text, p_batas integer, p_jendela_detik integer)
returns boolean language plpgsql volatile security invoker set search_path = '' as $$
declare
  durasi interval := make_interval(secs => p_jendela_detik);
begin
  if coalesce(p_kunci, '') !~ '[^[:space:]]' or coalesce(p_batas, 0) <= 0
     or coalesce(p_jendela_detik, 0) <= 0 then raise exception 'masukan_tidak_valid'; end if;
  insert into private.kuota as q (kunci, jendela_detik, mulai, jumlah)
  values (p_kunci, p_jendela_detik, clock_timestamp(), 1)
  on conflict (kunci, jendela_detik) do update set
    jumlah = case when excluded.mulai >= q.mulai + durasi then 1 else q.jumlah + 1 end,
    mulai = case when excluded.mulai >= q.mulai + durasi then excluded.mulai else q.mulai end
  where q.jumlah < p_batas or excluded.mulai >= q.mulai + durasi;
  return found;
end;
$$;

-- Kebijakan tabel anak mengikuti RLS tabel induknya. Klien hanya dapat SELECT.
do $$
declare
  tabel text;
begin
  foreach tabel in array array['toko','pengetahuan','produk','pelanggan','pesan','pesanan',
                                'pesanan_item','tanggal_tutup','pesan_pendamping','jejak_agen'] loop
    execute format('alter table public.%I enable row level security', tabel);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', tabel);
    execute format('grant select on public.%I to authenticated, service_role', tabel);
    if tabel not in ('toko','pesan','pesanan_item') then
      execute format('create policy baca_milik_sendiri on public.%I for select to authenticated
                      using (toko_id in (select id from public.toko))', tabel);
    end if;
  end loop;
end;
$$;
create policy baca_milik_sendiri on public.toko for select to authenticated
using (pemilik_id = (select auth.uid()));
create policy baca_milik_sendiri on public.pesan for select to authenticated
using (exists (select 1 from public.pelanggan p where p.id = pesan.pelanggan_id));
create policy baca_milik_sendiri on public.pesanan_item for select to authenticated
using (exists (select 1 from public.pesanan p where p.id = pesanan_item.pesanan_id));

grant update on public.toko to service_role;
grant insert, update on public.produk, public.pelanggan, public.pesan, public.pesanan to service_role;
grant insert, update, delete on public.pengetahuan, public.pesanan_item, public.tanggal_tutup to service_role;
grant insert on public.jejak_agen, public.pesan_pendamping to service_role;
revoke all on sequence private.nomor_pesanan from public, anon, authenticated, service_role;
grant usage on sequence private.nomor_pesanan to service_role;

-- Hanya fungsi milik migrasi ini yang diubah, tanpa mengubah izin fungsi proyek lain.
revoke all on function
  private.buat_toko(), private.jaga_identitas(), private.jaga_toko(), private.kunci_toko_produk(),
  private.rapikan_topik(), private.jaga_item(), private.jaga_pesanan(), private.proses_persetujuan()
from public, anon, authenticated, service_role;

revoke all on function
  private.kode_pesanan(), private.cek_kapasitas(uuid,date,integer), private.cek_tanggal(uuid,date,boolean),
  private.cek_detail(jsonb,text[]), private.cek_isi(public.pesanan,boolean),
  private.simpan_draf(uuid,uuid,date,text,jsonb),
  public.setujui_pesanan(uuid,uuid), public.pakai_kuota(text,integer,integer)
from public, anon, authenticated;
grant execute on function
  private.kode_pesanan(), private.cek_kapasitas(uuid,date,integer), private.cek_tanggal(uuid,date,boolean),
  private.cek_detail(jsonb,text[]), private.cek_isi(public.pesanan,boolean),
  private.simpan_draf(uuid,uuid,date,text,jsonb),
  public.setujui_pesanan(uuid,uuid), public.pakai_kuota(text,integer,integer)
to service_role;

-- Jangan menimpa bucket yang sudah ada. Hanya URL objek yang diketahui boleh dibaca publik.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('foto','foto',true,4194304,array['image/jpeg','image/png','image/webp']);
create policy batasi_foto_jagalapak on storage.objects as restrictive for all to anon, authenticated
using (bucket_id <> 'foto') with check (bucket_id <> 'foto');

alter publication supabase_realtime add table public.pesanan, public.pelanggan;
notify pgrst, 'reload schema';
commit;
