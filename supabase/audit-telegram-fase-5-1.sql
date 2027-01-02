-- Audit baca-saja Phase 5.1. Jalankan di SQL Editor Supabase production setelah migrasi 20270117000000 diterapkan.
-- Hanya metadata dan jumlah agregat; tidak menampilkan data pelanggan atau pesan.
begin transaction read only;
set local statement_timeout = '10s';

with kolom as (
  select data_type, is_nullable, column_default
  from information_schema.columns
  where table_schema = 'public' and table_name = 'pelanggan' and column_name = 'terakhir_pesan'
),
indeks as (
  select indexname, indexdef
  from pg_indexes
  where schemaname = 'public' and indexname = 'pelanggan_telegram_pilihan_idx'
)
select json_build_object(
  'bagian', 'metadata',
  'kolom_terakhir_pesan_ada', exists(select 1 from kolom),
  'kolom_terakhir_pesan_tipe', (select data_type from kolom),
  'kolom_terakhir_pesan_nullable', (select is_nullable from kolom),
  'indeks_pilihan_telegram_ada', exists(select 1 from indeks),
  'indeks_pilihan_telegram_definisi', (select indexdef from indeks)
)::text as hasil;

with telegram as (
  select id_kanal, toko_id, terakhir_pesan
  from public.pelanggan
  where kanal = 'telegram'
),
maks as (
  select id_kanal, max(terakhir_pesan) as terbaru
  from telegram
  group by id_kanal
),
per_chat as (
  select t.id_kanal, m.terbaru,
    count(*) as jumlah_toko,
    count(*) filter (where t.terakhir_pesan is not null) as jumlah_berpenanda,
    count(*) filter (where t.terakhir_pesan = m.terbaru) as jumlah_terbaru
  from telegram t
  join maks m on m.id_kanal = t.id_kanal
  group by t.id_kanal, m.terbaru
)
select json_build_object(
  'bagian', 'telegram',
  'pelanggan_telegram', (select count(*) from telegram),
  'pelanggan_telegram_berpenanda', (select count(*) from telegram where terakhir_pesan is not null),
  'pelanggan_telegram_tanpa_penanda', (select count(*) from telegram where terakhir_pesan is null),
  'chat_lebih_dari_satu_toko', (select count(*) from per_chat where jumlah_toko > 1),
  'chat_tanpa_riwayat_jelas', (select count(*) from per_chat where jumlah_berpenanda = 0),
  'chat_riwayat_ambigu', (select count(*) from per_chat where jumlah_terbaru > 1),
  'chat_terbaru_toko_nonaktif', (
    select count(distinct p.id_kanal)
    from per_chat p
    join telegram t on t.id_kanal = p.id_kanal and t.terakhir_pesan = p.terbaru
    join public.toko k on k.id = t.toko_id
    where k.status <> 'aktif'
  )
)::text as hasil;
