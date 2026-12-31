begin;

alter table public.toko
  add column if not exists gaya text not null default 'klasik',
  add column if not exists foto_sampul text,
  add column if not exists ongkir_per_km boolean not null default false,
  add column if not exists jarak_antar_maks_km integer,
  add column if not exists lokasi_lat float8,
  add column if not exists lokasi_lng float8;
alter table public.toko
  drop constraint if exists toko_warna_check,
  drop constraint if exists toko_langkah_dilewati_check,
  drop constraint if exists toko_gaya_check,
  drop constraint if exists toko_jarak_antar_maks_km_check,
  drop constraint if exists toko_lokasi_check;
alter table public.toko
  add constraint toko_warna_check
    check (warna in ('cokelat', 'merah', 'hijau', 'biru', 'pink', 'krem', 'ungu')),
  add constraint toko_langkah_dilewati_check
    check (langkah_dilewati <@ array['foto', 'tampilan', 'bayar', 'aturan', 'coba']),
  add constraint toko_gaya_check check (gaya in ('klasik', 'galeri', 'ringkas')),
  add constraint toko_jarak_antar_maks_km_check check (jarak_antar_maks_km > 0),
  add constraint toko_lokasi_check check (
    (lokasi_lat is null) = (lokasi_lng is null)
    and lokasi_lat between -90 and 90 and lokasi_lng between -180 and 180
  );

alter table public.produk add column if not exists urutan integer not null default 0;

alter table public.pesanan
  add column if not exists tujuan_lat float8,
  add column if not exists tujuan_lng float8,
  add column if not exists jarak_m integer;
alter table public.pesanan
  drop constraint if exists pesanan_tujuan_check,
  drop constraint if exists pesanan_jarak_m_check;
alter table public.pesanan
  add constraint pesanan_tujuan_check check (
    (tujuan_lat is null) = (tujuan_lng is null)
    and tujuan_lat between -90 and 90 and tujuan_lng between -180 and 180
  ),
  add constraint pesanan_jarak_m_check check (jarak_m >= 0);

notify pgrst, 'reload schema';
commit;
