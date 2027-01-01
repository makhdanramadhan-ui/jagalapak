-- Kuelola v2: skema database. Upgrade-safe di atas empat kondisi awal:
--   a) kosong (rantai kanonik), b) dasar saja, c) dasar + Instagram main,
--   d) varian pembayaran 67ef329 dengan atau tanpa tampilan_dan_jarak.
-- Tidak mengubah konfigurasi toko contoh, tidak menyalin SQL demo.
begin;

-- 1. Lepas trigger lama yang akan diganti. Fungsi lama dibuang setelah diganti
--    agar jalur lama tidak dapat memintas versi atau memotong stok lagi.
drop trigger if exists jaga_item on public.pesanan_item;
drop trigger if exists jaga_pesanan on public.pesanan;
drop trigger if exists proses_persetujuan on public.pesanan;

-- 2. Kolom toko dari cabang pembayaran/tampilan yang mungkin belum ada.
alter table public.toko
  add column if not exists ig_account_id text unique,
  add column if not exists cara_bayar text,
  add column if not exists qris_url text,
  add column if not exists rekening text not null default '',
  add column if not exists nama_penerima text not null default '',
  add column if not exists ongkir integer check (ongkir >= 0),
  add column if not exists wilayah_antar text not null default '',
  add column if not exists gaya text not null default 'klasik',
  add column if not exists foto_sampul text,
  add column if not exists logo_url text,
  add column if not exists ongkir_per_km boolean not null default false,
  add column if not exists jarak_antar_maks_km integer,
  add column if not exists lokasi_lat float8,
  add column if not exists lokasi_lng float8;

-- 3. Kolom baru v2 pada toko.
alter table public.toko
  add column if not exists buka_pukul time,
  add column if not exists tutup_pukul time,
  add column if not exists hari_buka smallint[] not null default '{0,1,2,3,4,5,6}',
  add column if not exists preferensi_push jsonb not null
    default '{"pesanan": true, "percakapan": true, "pembayaran": true, "refund": true}'::jsonb;

do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.toko'::regclass and contype = 'c'
      and (pg_get_constraintdef(oid) like '%langkah_dilewati%'
        or pg_get_constraintdef(oid) like '%warna = ANY%'
        or pg_get_constraintdef(oid) like '%cara_bayar%'
        or pg_get_constraintdef(oid) like '%qris_url%'
        or pg_get_constraintdef(oid) like '%gaya = ANY%'
        or pg_get_constraintdef(oid) like '%ongkir >= 0%'
        or pg_get_constraintdef(oid) like '%jarak_antar_maks_km%'
        or pg_get_constraintdef(oid) like '%lokasi_lat%')
  loop
    execute format('alter table public.toko drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.toko
  add constraint toko_warna_check
    check (warna in ('cokelat', 'merah', 'hijau', 'biru', 'pink', 'krem', 'ungu')),
  add constraint toko_langkah_dilewati_check
    check (langkah_dilewati <@ array['foto', 'tampilan', 'bayar', 'aturan', 'coba']),
  add constraint toko_cara_bayar_check
    check (cara_bayar is null or cara_bayar in ('di_muka', 'saat_ambil')),
  add constraint toko_tujuan_bayar_check
    check (cara_bayar is distinct from 'di_muka' or qris_url is not null or rekening ~ '[^[:space:]]'),
  add constraint toko_gaya_check check (gaya in ('klasik', 'galeri', 'ringkas')),
  add constraint toko_ongkir_check check (ongkir is null or ongkir >= 0),
  add constraint toko_waktu_check check (
    (buka_pukul is null) = (tutup_pukul is null)
    and (buka_pukul is null or buka_pukul < tutup_pukul)
  ),
  add constraint toko_jarak_antar_maks_km_check check (jarak_antar_maks_km is null or jarak_antar_maks_km > 0),
  add constraint toko_lokasi_check check (
    (lokasi_lat is null) = (lokasi_lng is null)
    and (lokasi_lat is null or (lokasi_lat between -90 and 90 and lokasi_lng between -180 and 180))
  ),
  add constraint toko_hari_buka_check check (
    array_position(hari_buka, null) is null
    and hari_buka <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]
  ),
  add constraint toko_preferensi_push_check check (
    jsonb_typeof(preferensi_push) = 'object'
    and (preferensi_push - array['pesanan', 'percakapan', 'pembayaran', 'refund']) = '{}'::jsonb
    and coalesce(jsonb_typeof(preferensi_push -> 'pesanan'), 'boolean') = 'boolean'
    and coalesce(jsonb_typeof(preferensi_push -> 'percakapan'), 'boolean') = 'boolean'
    and coalesce(jsonb_typeof(preferensi_push -> 'pembayaran'), 'boolean') = 'boolean'
    and coalesce(jsonb_typeof(preferensi_push -> 'refund'), 'boolean') = 'boolean'
  );

-- 4. Kolom produk/pelanggan/pesan.
alter table public.produk add column if not exists urutan integer not null default 0;

alter table public.pelanggan
  add column if not exists mode_percakapan text not null default 'ai',
  add column if not exists manual_sampai timestamptz,
  add column if not exists balasan_penjual_pada timestamptz;

do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.pelanggan'::regclass and contype = 'c'
      and (pg_get_constraintdef(oid) like '%kanal = ANY%'
        or pg_get_constraintdef(oid) like '%mode_percakapan%')
  loop
    execute format('alter table public.pelanggan drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.pelanggan
  add constraint pelanggan_kanal_check check (kanal in ('whatsapp', 'instagram', 'web', 'uji')),
  add constraint pelanggan_mode_check check (
    mode_percakapan in ('ai', 'menunggu_penjual', 'manual')
    and ((mode_percakapan = 'manual') = (manual_sampai is not null))
  );

alter table public.pesan
  add column if not exists toko_id uuid,
  add column if not exists foto_url text,
  add column if not exists id_pesan_kanal text,
  add column if not exists waktu_kanal timestamptz,
  add column if not exists diterima_pada timestamptz default now(),
  add column if not exists akun_kanal text;

update public.pesan m
set toko_id = c.toko_id, diterima_pada = coalesce(m.diterima_pada, m.dibuat_pada)
from public.pelanggan c
where c.id = m.pelanggan_id and (m.toko_id is null or m.diterima_pada is null);

alter table public.pesan
  alter column toko_id set not null,
  alter column diterima_pada set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.pesan'::regclass and contype = 'f'
      and conname = 'pesan_toko_pelanggan_fkey'
  ) then
    alter table public.pesan
      add constraint pesan_toko_pelanggan_fkey
      foreign key (toko_id, pelanggan_id) references public.pelanggan(toko_id, id) on delete restrict;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.pesan'::regclass and contype = 'u'
      and conname = 'pesan_toko_id_id_key'
  ) then
    alter table public.pesan add constraint pesan_toko_id_id_key unique (toko_id, id);
  end if;
end $$;

create unique index if not exists pesan_kanal_unik
  on public.pesan (toko_id, coalesce(akun_kanal, ''), arah, id_pesan_kanal)
  where id_pesan_kanal is not null;

-- 5. Kolom pesanan v2 dan normalisasi CHECK status.
alter table public.pesanan
  add column if not exists jam_ambil time,
  add column if not exists cara_terima text not null default 'ambil',
  add column if not exists alamat_antar text,
  add column if not exists ongkir integer not null default 0,
  add column if not exists diajukan_pada timestamptz,
  add column if not exists versi integer not null default 1,
  add column if not exists perlu_rekonsiliasi boolean not null default false,
  add column if not exists selesai_pada timestamptz,
  add column if not exists dibatalkan_pada timestamptz,
  add column if not exists alasan_batal text,
  add column if not exists tujuan_lat float8,
  add column if not exists tujuan_lng float8,
  add column if not exists jarak_m integer;

update public.pesanan
set cara_terima = 'ambil', ongkir = 0
where cara_terima is null or ongkir is null;

update public.pesanan set perlu_rekonsiliasi = false where perlu_rekonsiliasi is null;
update public.pesanan set versi = 1 where versi is null;

do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.pesanan'::regclass and contype = 'c'
      and (pg_get_constraintdef(oid) like '%status = ANY%'
        or pg_get_constraintdef(oid) like '%diputuskan_pada%'
        or pg_get_constraintdef(oid) like '%alasan_tolak%'
        or pg_get_constraintdef(oid) like '%nota_terkirim%'
        or pg_get_constraintdef(oid) like '%cara_terima%'
        or pg_get_constraintdef(oid) like '%alamat_antar%'
        or pg_get_constraintdef(oid) like '%tujuan_lat%'
        or pg_get_constraintdef(oid) like '%jarak_m%')
  loop
    execute format('alter table public.pesanan drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.pesanan
  add constraint pesanan_status_check check (
    status in ('draf', 'menunggu', 'disetujui', 'diproses', 'siap_diambil',
               'siap_dikirim', 'selesai', 'ditolak', 'dibatalkan')
  ),
  add constraint pesanan_alasan_tolak_check check (
    (status = 'ditolak') = (alasan_tolak is not null)
    and (alasan_tolak is null or alasan_tolak ~ '[^[:space:]]')
  ),
  add constraint pesanan_diputuskan_check check (
    status = 'dibatalkan'
    or (status in ('disetujui', 'diproses', 'siap_diambil', 'siap_dikirim', 'selesai', 'ditolak'))
      = (diputuskan_pada is not null)
  ),
  add constraint pesanan_nota_check check (not nota_terkirim or status in ('disetujui', 'selesai')),
  add constraint pesanan_cara_terima_check check (
    (cara_terima = 'ambil' and alamat_antar is null and ongkir = 0)
    or (cara_terima = 'antar' and coalesce(alamat_antar, '') ~ '[^[:space:]]' and ongkir >= 0)
  ),
  add constraint pesanan_versi_check check (versi >= 1),
  add constraint pesanan_waktu_selesai_check check (selesai_pada is null or status = 'selesai'),
  add constraint pesanan_waktu_batal_check check (dibatalkan_pada is null or status = 'dibatalkan'),
  add constraint pesanan_tujuan_check check (
    (tujuan_lat is null) = (tujuan_lng is null)
    and (tujuan_lat is null or (tujuan_lat between -90 and 90 and tujuan_lng between -180 and 180))
  ),
  add constraint pesanan_jarak_m_check check (jarak_m is null or jarak_m >= 0);

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.pesanan'::regclass and contype = 'u'
      and conname = 'pesanan_toko_id_id_key'
  ) then
    alter table public.pesanan add constraint pesanan_toko_id_id_key unique (toko_id, id);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.produk'::regclass and contype = 'u'
      and conname = 'produk_toko_id_id_key'
  ) then
    alter table public.produk add constraint produk_toko_id_id_key unique (toko_id, id);
  end if;
end $$;

-- 6. pesanan_item membawa toko_id dan FK gabungan.
alter table public.pesanan_item add column if not exists toko_id uuid;

update public.pesanan_item i
set toko_id = p.toko_id
from public.pesanan p
where p.id = i.pesanan_id and i.toko_id is null;

alter table public.pesanan_item alter column toko_id set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.pesanan_item'::regclass and contype = 'f'
      and conname = 'pesanan_item_toko_pesanan_fkey'
  ) then
    alter table public.pesanan_item
      add constraint pesanan_item_toko_pesanan_fkey
      foreign key (toko_id, pesanan_id) references public.pesanan(toko_id, id) on delete restrict;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.pesanan_item'::regclass and contype = 'f'
      and conname = 'pesanan_item_toko_produk_fkey'
  ) then
    alter table public.pesanan_item
      add constraint pesanan_item_toko_produk_fkey
      foreign key (toko_id, produk_id) references public.produk(toko_id, id) on delete restrict;
  end if;
end $$;

-- 7. tabel bukti_bayar: ada di varian pembayaran, belum ada di dasar/main.
create table if not exists public.bukti_bayar (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references public.toko(id) on delete restrict,
  pelanggan_id uuid not null,
  pesanan_id uuid not null,
  status text not null default 'belum_dicek' check (status in ('cocok', 'tidak_cocok', 'belum_dicek')),
  foto text,
  sidik text not null check (length(sidik) = 64),
  nomor_referensi text,
  temuan text[] not null default '{}',
  dibuat_pada timestamptz not null default now(),
  pesan_id uuid,
  dikirim_pada timestamptz,
  diterima_pada timestamptz,
  dinilai_pada timestamptz,
  tepat_waktu boolean,
  nomor_percobaan smallint,
  dihapus_pada timestamptz,
  foreign key (toko_id, pelanggan_id, pesanan_id)
    references public.pesanan(toko_id, pelanggan_id, id) on delete restrict
);

alter table public.bukti_bayar
  add column if not exists pesan_id uuid,
  add column if not exists dikirim_pada timestamptz,
  add column if not exists diterima_pada timestamptz,
  add column if not exists dinilai_pada timestamptz,
  add column if not exists tepat_waktu boolean,
  add column if not exists nomor_percobaan smallint,
  add column if not exists dihapus_pada timestamptz;

update public.bukti_bayar
set diterima_pada = coalesce(dikirim_pada, dibuat_pada)
where diterima_pada is null;

do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.bukti_bayar'::regclass and contype = 'c'
      and (pg_get_constraintdef(oid) like '%foto ~%'
        or pg_get_constraintdef(oid) like '%nomor_percobaan%')
  loop
    execute format('alter table public.bukti_bayar drop constraint %I', c.conname);
  end loop;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.bukti_bayar'::regclass and contype = 'f'
      and conname = 'bukti_bayar_toko_pesan_fkey'
  ) then
    alter table public.bukti_bayar
      add constraint bukti_bayar_toko_pesan_fkey
      foreign key (toko_id, pesan_id) references public.pesan(toko_id, id) on delete restrict;
  end if;
end $$;

alter table public.bukti_bayar
  alter column foto drop not null,
  add constraint bukti_bayar_foto_check check (foto is null or foto ~ '[^[:space:]]'),
  add constraint bukti_bayar_percobaan_check check (nomor_percobaan is null or nomor_percobaan between 1 and 5);

create index if not exists bukti_pesanan on public.bukti_bayar (pesanan_id, dibuat_pada desc);
create unique index if not exists bukti_satu_per_pesanan on public.bukti_bayar (pesanan_id) where status = 'cocok';
create unique index if not exists bukti_foto_sekali on public.bukti_bayar (toko_id, sidik) where status = 'cocok';
create unique index if not exists bukti_referensi_sekali on public.bukti_bayar (toko_id, nomor_referensi) where status = 'cocok';
create unique index if not exists bukti_pesan_unik on public.bukti_bayar (toko_id, pesan_id) where pesan_id is not null;
create unique index if not exists bukti_percobaan_unik on public.bukti_bayar (pesanan_id, nomor_percobaan)
  where nomor_percobaan is not null;

-- 8. langganan_notifikasi: ada di varian pembayaran, belum ada di dasar/main.
create table if not exists public.langganan_notifikasi (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references public.toko(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  dibuat_pada timestamptz not null default now()
);
create index if not exists langganan_toko on public.langganan_notifikasi (toko_id);

-- 9. Tabel transaksi baru v2.
create table if not exists public.revisi_pesanan (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references public.toko(id) on delete restrict,
  pesanan_id uuid not null,
  versi_dasar integer not null check (versi_dasar >= 1),
  rincian jsonb not null check (jsonb_typeof(rincian) = 'object'),
  status text not null default 'diusulkan' check (status in ('diusulkan', 'diterapkan', 'gugur')),
  dikonfirmasi_pada timestamptz,
  dibuat_pada timestamptz not null default now(),
  unique (toko_id, id),
  foreign key (toko_id, pesanan_id) references public.pesanan(toko_id, id) on delete restrict,
  check ((status = 'diterapkan') = (dikonfirmasi_pada is not null))
);
create unique index if not exists revisi_terbuka_satu on public.revisi_pesanan (toko_id, pesanan_id)
  where status = 'diusulkan';
create index if not exists revisi_pesanan_idx on public.revisi_pesanan (toko_id, pesanan_id, dibuat_pada desc);

create table if not exists public.pembayaran (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references public.toko(id) on delete restrict,
  pesanan_id uuid not null,
  metode text not null check (metode in ('di_muka', 'saat_ambil')),
  status text not null default 'belum_ditagih' check (status in (
    'belum_ditagih', 'menunggu_bayar', 'memeriksa', 'perlu_cek', 'bukti_cocok',
    'saat_serah', 'lunas', 'kedaluwarsa', 'dibatalkan'
  )),
  nominal integer not null check (nominal >= 0),
  dana_diterima integer check (dana_diterima >= 0),
  tujuan_snapshot jsonb not null default '{}'::jsonb check (jsonb_typeof(tujuan_snapshot) = 'object'),
  durasi_detik integer not null check (durasi_detik > 0),
  instruksi_terkirim_pada timestamptz,
  kedaluwarsa_pada timestamptz,
  lunas_pada timestamptz,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  unique (toko_id, pesanan_id),
  unique (toko_id, id),
  foreign key (toko_id, pesanan_id) references public.pesanan(toko_id, id) on delete restrict,
  check ((instruksi_terkirim_pada is null) = (kedaluwarsa_pada is null)),
  check (kedaluwarsa_pada is null
    or kedaluwarsa_pada = instruksi_terkirim_pada + durasi_detik * interval '1 second')
);
create index if not exists pembayaran_kedaluwarsa on public.pembayaran (kedaluwarsa_pada, pesanan_id)
  where status in ('menunggu_bayar', 'memeriksa', 'perlu_cek');

create table if not exists public.reservasi (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references public.toko(id) on delete restrict,
  pesanan_id uuid not null,
  jenis text not null check (jenis in ('stok', 'slot')),
  produk_id uuid,
  tanggal date,
  jumlah integer not null check (jumlah > 0),
  status text not null default 'ditahan' check (status in ('ditahan', 'digunakan', 'dilepas')),
  dibuat_pada timestamptz not null default now(),
  diubah_pada timestamptz not null default now(),
  unique (toko_id, id),
  foreign key (toko_id, pesanan_id) references public.pesanan(toko_id, id) on delete restrict,
  foreign key (toko_id, produk_id) references public.produk(toko_id, id) on delete restrict,
  check (
    (jenis = 'stok' and produk_id is not null and tanggal is null)
    or (jenis = 'slot' and produk_id is null and tanggal is not null and jumlah = 1)
  )
);
create unique index if not exists reservasi_stok_unik on public.reservasi (pesanan_id, produk_id)
  where jenis = 'stok';
create unique index if not exists reservasi_slot_unik on public.reservasi (pesanan_id)
  where jenis = 'slot';
create index if not exists reservasi_produk_ditahan on public.reservasi (toko_id, produk_id)
  where jenis = 'stok' and status = 'ditahan';
create index if not exists reservasi_tanggal_ditahan on public.reservasi (toko_id, tanggal)
  where jenis = 'slot' and status in ('ditahan', 'digunakan');

create table if not exists public.refund (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references public.toko(id) on delete restrict,
  pesanan_id uuid not null,
  nominal integer not null check (nominal > 0),
  alasan text not null check (alasan ~ '[^[:space:]]'),
  status text not null default 'menunggu_bukti'
    check (status in ('menunggu_bukti', 'tercatat', 'dibatalkan')),
  dibuat_pada timestamptz not null default now(),
  transfer_pada timestamptz,
  foto text,
  dihapus_pada timestamptz,
  dibatalkan_pada timestamptz,
  alasan_batal text,
  unique (toko_id, id),
  unique (toko_id, pesanan_id, id),
  foreign key (toko_id, pesanan_id) references public.pesanan(toko_id, id) on delete restrict,
  check (status <> 'tercatat' or (transfer_pada is not null and foto is not null)),
  check (status <> 'dibatalkan' or (dibatalkan_pada is not null and coalesce(alasan_batal, '') ~ '[^[:space:]]'))
);
create index if not exists refund_pesanan on public.refund (toko_id, pesanan_id, dibuat_pada desc);

create table if not exists public.mutasi_penjualan (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references public.toko(id) on delete restrict,
  pesanan_id uuid not null,
  jenis text not null check (jenis in ('penjualan', 'refund')),
  refund_id uuid,
  nilai bigint not null check (nilai <> 0),
  terjadi_pada timestamptz not null default now(),
  dibuat_pada timestamptz not null default now(),
  unique (toko_id, id),
  foreign key (toko_id, pesanan_id) references public.pesanan(toko_id, id) on delete restrict,
  foreign key (toko_id, pesanan_id, refund_id)
    references public.refund(toko_id, pesanan_id, id) on delete restrict,
  check (
    (jenis = 'penjualan' and refund_id is null and nilai > 0)
    or (jenis = 'refund' and refund_id is not null and nilai < 0)
  )
);
create unique index if not exists mutasi_penjualan_satu on public.mutasi_penjualan (pesanan_id)
  where jenis = 'penjualan';
create unique index if not exists mutasi_refund_satu on public.mutasi_penjualan (refund_id)
  where refund_id is not null;
create index if not exists mutasi_toko_waktu on public.mutasi_penjualan (toko_id, terjadi_pada);

create table if not exists public.notifikasi (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references public.toko(id) on delete restrict,
  kategori text not null check (kategori ~ '[^[:space:]]'),
  kunci_peristiwa text not null check (kunci_peristiwa ~ '[^[:space:]]'),
  pesanan_id uuid,
  pelanggan_id uuid,
  dibaca_pada timestamptz,
  perlu_tindakan boolean not null default false,
  selesai_pada timestamptz,
  kedaluwarsa_pada timestamptz,
  pengingat_ke smallint not null default 0 check (pengingat_ke between 0 and 2),
  pengingat_berikutnya timestamptz,
  dibuat_pada timestamptz not null default now(),
  unique (toko_id, kunci_peristiwa),
  unique (toko_id, id),
  foreign key (toko_id, pelanggan_id) references public.pelanggan(toko_id, id) on delete restrict,
  foreign key (toko_id, pesanan_id) references public.pesanan(toko_id, id) on delete restrict
);
create index if not exists notifikasi_toko on public.notifikasi (toko_id, dibuat_pada desc, id);
create index if not exists notifikasi_pengingat on public.notifikasi (pengingat_berikutnya)
  where pengingat_berikutnya is not null and selesai_pada is null;

create table if not exists public.kasus_pesanan (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references public.toko(id) on delete restrict,
  pesanan_id uuid not null,
  jenis text not null check (jenis in (
    'pembatalan', 'sengketa_dana', 'bukti_telat', 'stok', 'jadwal', 'bukti_ambigu'
  )),
  status text not null default 'terbuka' check (status in ('terbuka', 'ditutup')),
  alasan text not null check (alasan ~ '[^[:space:]]'),
  dana_diterima integer check (dana_diterima >= 0),
  dibuat_pada timestamptz not null default now(),
  ditutup_pada timestamptz,
  unique (toko_id, id),
  foreign key (toko_id, pesanan_id) references public.pesanan(toko_id, id) on delete restrict,
  check ((status = 'ditutup') = (ditutup_pada is not null))
);
create unique index if not exists kasus_terbuka_satu on public.kasus_pesanan (toko_id, pesanan_id, jenis)
  where status = 'terbuka';
create index if not exists kasus_pesanan_idx on public.kasus_pesanan (toko_id, pesanan_id, dibuat_pada desc);

-- 10. Tabel internal server (schema private).
create table if not exists private.integrasi_instagram (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references public.toko(id) on delete restrict,
  akun_ig text not null check (akun_ig ~ '[^[:space:]]'),
  token_terenkripsi text,
  aktif boolean not null default true,
  kursor text,
  diperbarui_pada timestamptz not null default now(),
  dibuat_pada timestamptz not null default now(),
  unique (toko_id, akun_ig)
);
create unique index if not exists integrasi_ig_satu_toko on private.integrasi_instagram (toko_id)
  where aktif;
create unique index if not exists integrasi_ig_satu_akun on private.integrasi_instagram (akun_ig)
  where aktif;

create table if not exists private.akses_dokumen (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references public.toko(id) on delete restrict,
  pesanan_id uuid not null,
  jenis text not null check (jenis in ('lacak', 'nota')),
  sidik_token text not null unique check (length(sidik_token) >= 32),
  token_kirim text,
  terbit_pada timestamptz not null default now(),
  berlaku_sampai timestamptz,
  dicabut_pada timestamptz,
  foreign key (toko_id, pesanan_id) references public.pesanan(toko_id, id) on delete restrict
);
create unique index if not exists akses_dokumen_aktif
  on private.akses_dokumen (toko_id, pesanan_id, jenis) where dicabut_pada is null;

create table if not exists private.operasi (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references public.toko(id) on delete restrict,
  aktor text not null check (aktor ~ '[^[:space:]]'),
  aksi text not null check (aksi ~ '[^[:space:]]'),
  kunci text not null check (kunci ~ '[^[:space:]]'),
  sidik_input text not null,
  hasil_minimal jsonb not null default '{}'::jsonb,
  dibuat_pada timestamptz not null default now(),
  unique (toko_id, aktor, aksi, kunci)
);

create table if not exists private.pekerjaan (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references public.toko(id) on delete restrict,
  jenis text not null check (jenis ~ '[^[:space:]]'),
  kunci_unik text not null check (kunci_unik ~ '[^[:space:]]'),
  referensi jsonb not null default '{}'::jsonb check (jsonb_typeof(referensi) = 'object'),
  status text not null default 'siap' check (status in ('siap', 'berjalan', 'berhasil', 'perlu_cek')),
  coba integer not null default 0 check (coba >= 0),
  tersedia_pada timestamptz not null default now(),
  dikunci_sampai timestamptz,
  id_eksternal text,
  galat text,
  dibuat_pada timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  unique (toko_id, jenis, kunci_unik)
);
create index if not exists pekerjaan_antrean on private.pekerjaan (status, tersedia_pada);

create table if not exists private.riwayat_pesanan (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references public.toko(id) on delete restrict,
  pesanan_id uuid not null,
  versi integer not null check (versi >= 1),
  aksi text not null check (aksi ~ '[^[:space:]]'),
  pelaku text not null check (pelaku ~ '[^[:space:]]'),
  status_awal text,
  status_akhir text,
  alasan text,
  terjadi_pada timestamptz not null default now(),
  foreign key (toko_id, pesanan_id) references public.pesanan(toko_id, id) on delete restrict,
  unique (toko_id, pesanan_id, versi)
);

-- 11. Tandai pesanan warisan yang belum memiliki pembayaran v2.
update public.pesanan p
set perlu_rekonsiliasi = true
where p.status <> 'draf'
  and not exists (select 1 from public.pembayaran b where b.pesanan_id = p.id);

-- 12. Fungsi bersama yang disesuaikan.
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

create or replace function private.jaga_item() returns trigger
language plpgsql set search_path = '' as $$
declare
  induk public.pesanan;
  barang public.produk;
  izin text := coalesce(current_setting('app.revisi_pesanan', true), '');
begin
  select * into induk from public.pesanan
  where id = case when tg_op = 'DELETE' then old.pesanan_id else new.pesanan_id end for update;
  if not found then raise exception 'tidak_ditemukan'; end if;
  if induk.status <> 'draf' and izin <> induk.id::text then
    raise exception 'status_tidak_sesuai';
  end if;
  if tg_op = 'DELETE' then return old; end if;

  select * into barang from public.produk
  where id = new.produk_id and toko_id = induk.toko_id and aktif for share;
  if not found then raise exception 'tidak_ditemukan'; end if;
  perform private.cek_detail(new.detail, barang.detail_wajib);
  perform private.cek_tanggal(induk.toko_id, induk.tanggal_ambil, barang.cara_jual = 'preorder');
  new.toko_id := induk.toko_id;
  new.nama_produk := barang.nama;
  new.harga_satuan := barang.harga;
  new.cara_jual := barang.cara_jual;
  if new.jumlah::bigint * barang.harga > 2147483647 then raise exception 'masukan_tidak_valid'; end if;
  return new;
end;
$$;
create trigger jaga_item before insert or update or delete on public.pesanan_item
for each row execute function private.jaga_item();

create or replace function private.jaga_pesanan() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draf' then raise exception 'status_tidak_sesuai'; end if;
    perform private.cek_tanggal(new.toko_id, new.tanggal_ambil, false);
    return new;
  end if;

  if new.nota_terkirim is distinct from old.nota_terkirim
     and (old.nota_terkirim or old.status not in ('disetujui', 'selesai')) then
    raise exception 'status_tidak_sesuai';
  end if;
  if old.diputuskan_pada is not null and new.diputuskan_pada is distinct from old.diputuskan_pada then
    raise exception 'status_tidak_sesuai';
  end if;
  if new.versi < old.versi then
    raise exception 'masukan_tidak_valid';
  end if;

  if new.status = old.status then
    if new.status = 'draf' then
      perform private.cek_tanggal(new.toko_id, new.tanggal_ambil, false);
    end if;
  elsif old.status = 'draf' and new.status = 'menunggu' then
    perform private.cek_tanggal(new.toko_id, new.tanggal_ambil, private.cek_isi(old, true));
  elsif old.status = 'menunggu' and new.status in ('disetujui', 'ditolak') then
    new.diputuskan_pada := coalesce(old.diputuskan_pada, clock_timestamp());
  elsif old.status = 'disetujui' and new.status in ('diproses', 'dibatalkan') then
    null;
  elsif old.status = 'diproses' and new.status in ('siap_diambil', 'siap_dikirim', 'dibatalkan') then
    null;
  elsif old.status in ('siap_diambil', 'siap_dikirim') and new.status in ('selesai', 'dibatalkan') then
    null;
  elsif old.status in ('draf', 'menunggu', 'disetujui', 'diproses', 'siap_diambil', 'siap_dikirim')
    and new.status = 'dibatalkan' then
    null;
  elsif old.status = 'dibatalkan' and new.status = 'disetujui' then
    null;
  else
    raise exception 'status_tidak_sesuai';
  end if;

  if new.status = 'selesai' and new.selesai_pada is null then
    new.selesai_pada := clock_timestamp();
  end if;
  if new.status = 'dibatalkan' and new.dibatalkan_pada is null then
    new.dibatalkan_pada := clock_timestamp();
  end if;
  return new;
end;
$$;
create trigger jaga_pesanan before insert or update on public.pesanan
for each row execute function private.jaga_pesanan();

-- 13. stok_ditahan v2 berbasis reservasi; pemicu; fungsi lama dipensiunkan.
create or replace function public.stok_ditahan(p_toko_id uuid) returns table (produk_id uuid, jumlah integer)
language sql stable security invoker set search_path = '' as $$
  select r.produk_id, sum(r.jumlah)::integer
  from public.reservasi r
  where r.toko_id = p_toko_id and r.jenis = 'stok' and r.status = 'ditahan'
  group by r.produk_id;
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

drop function if exists public.setujui_pesanan(uuid, uuid);
drop function if exists public.batalkan_kedaluwarsa();
drop function if exists private.simpan_draf(uuid, uuid, date, text, jsonb);
drop function if exists private.cek_stok(public.pesanan);
drop function if exists private.proses_persetujuan();

revoke all on function public.stok_ditahan(uuid), public.pemicu_sah(uuid)
  from public, anon, authenticated;
grant execute on function public.stok_ditahan(uuid), public.pemicu_sah(uuid)
  to service_role;

-- 14. Hak akses: semua tabel publik memakai RLS. Tabel v2 hanya dapat dibaca
--     service_role; penulisan order melalui RPC v2 (SECURITY DEFINER).
alter table public.toko enable row level security;
alter table public.pengetahuan enable row level security;
alter table public.produk enable row level security;
alter table public.pelanggan enable row level security;
alter table public.pesan enable row level security;
alter table public.pesanan enable row level security;
alter table public.pesanan_item enable row level security;
alter table public.tanggal_tutup enable row level security;
alter table public.pesan_pendamping enable row level security;
alter table public.jejak_agen enable row level security;
alter table public.bukti_bayar enable row level security;
alter table public.langganan_notifikasi enable row level security;
alter table public.revisi_pesanan enable row level security;
alter table public.pembayaran enable row level security;
alter table public.reservasi enable row level security;
alter table public.refund enable row level security;
alter table public.mutasi_penjualan enable row level security;
alter table public.notifikasi enable row level security;
alter table public.kasus_pesanan enable row level security;

revoke all on public.bukti_bayar, public.langganan_notifikasi, public.revisi_pesanan,
  public.pembayaran, public.reservasi, public.refund, public.mutasi_penjualan,
  public.notifikasi, public.kasus_pesanan
  from public, anon, authenticated, service_role;
grant select on public.bukti_bayar, public.langganan_notifikasi, public.revisi_pesanan,
  public.pembayaran, public.reservasi, public.refund, public.mutasi_penjualan,
  public.notifikasi, public.kasus_pesanan
  to service_role;

drop policy if exists baca_milik_sendiri on public.bukti_bayar;

-- Penulisan langsung tabel order ditutup; semua lewat RPC v2.
revoke insert, update, delete on public.pesanan, public.pesanan_item, public.bukti_bayar
  from service_role;

revoke all on private.integrasi_instagram, private.akses_dokumen, private.operasi,
  private.pekerjaan, private.riwayat_pesanan
  from public, anon, authenticated, service_role;
grant select on private.integrasi_instagram, private.akses_dokumen, private.operasi,
  private.pekerjaan, private.riwayat_pesanan
  to service_role;
alter table private.integrasi_instagram enable row level security;
alter table private.akses_dokumen enable row level security;
alter table private.operasi enable row level security;
alter table private.pekerjaan enable row level security;
alter table private.riwayat_pesanan enable row level security;

-- 15. Bucket bukti privat (bila belum ada).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bukti', 'bukti', false, 4194304, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
drop policy if exists batasi_bukti_jagalapak on storage.objects;
create policy batasi_bukti_jagalapak on storage.objects as restrictive for all to anon, authenticated
using (bucket_id <> 'bukti') with check (bucket_id <> 'bukti');

notify pgrst, 'reload schema';
commit;
