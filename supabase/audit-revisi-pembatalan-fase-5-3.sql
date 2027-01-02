-- Audit baca-saja Phase 5.3. Jalankan di SQL Editor Supabase production
-- setelah migrasi 20270119000000_revisi_pembatalan.sql diterapkan.
-- Hanya metadata dan agregat; tidak menampilkan data pelanggan atau pesan.
begin transaction read only;
set local statement_timeout = '10s';

with kolom as (
  select column_name, data_type, is_nullable
  from information_schema.columns
  where table_schema = 'public' and table_name = 'kasus_pesanan'
    and column_name in ('keputusan_pembatalan', 'alasan_penjual', 'pesan_persetujuan_id')
),
indeks as (
  select indexname, indexdef
  from pg_indexes
  where schemaname = 'public' and indexname = 'kasus_pembatalan_terbuka'
),
fungsi as (
  select
    to_regprocedure('public.batalkan_pesanan_v2(uuid,uuid,uuid,text,text,integer)') is not null as batal_ada,
    to_regprocedure('public.putuskan_pembatalan_v2(uuid,uuid,text,text,integer,text,text,integer,integer,date,time,uuid)') is not null as putus_ada,
    case when to_regprocedure('public.batalkan_pesanan_v2(uuid,uuid,uuid,text,text,integer)') is not null
      then has_function_privilege('anon', to_regprocedure('public.batalkan_pesanan_v2(uuid,uuid,uuid,text,text,integer)'), 'EXECUTE') else false end as anon_batal,
    case when to_regprocedure('public.batalkan_pesanan_v2(uuid,uuid,uuid,text,text,integer)') is not null
      then has_function_privilege('authenticated', to_regprocedure('public.batalkan_pesanan_v2(uuid,uuid,uuid,text,text,integer)'), 'EXECUTE') else false end as auth_batal,
    case when to_regprocedure('public.batalkan_pesanan_v2(uuid,uuid,uuid,text,text,integer)') is not null
      then has_function_privilege('service_role', to_regprocedure('public.batalkan_pesanan_v2(uuid,uuid,uuid,text,text,integer)'), 'EXECUTE') else false end as service_batal,
    case when to_regprocedure('public.putuskan_pembatalan_v2(uuid,uuid,text,text,integer,text,text,integer,integer,date,time,uuid)') is not null
      then has_function_privilege('anon', to_regprocedure('public.putuskan_pembatalan_v2(uuid,uuid,text,text,integer,text,text,integer,integer,date,time,uuid)'), 'EXECUTE') else false end as anon_putus,
    case when to_regprocedure('public.putuskan_pembatalan_v2(uuid,uuid,text,text,integer,text,text,integer,integer,date,time,uuid)') is not null
      then has_function_privilege('authenticated', to_regprocedure('public.putuskan_pembatalan_v2(uuid,uuid,text,text,integer,text,text,integer,integer,date,time,uuid)'), 'EXECUTE') else false end as auth_putus,
    case when to_regprocedure('public.putuskan_pembatalan_v2(uuid,uuid,text,text,integer,text,text,integer,integer,date,time,uuid)') is not null
      then has_function_privilege('service_role', to_regprocedure('public.putuskan_pembatalan_v2(uuid,uuid,text,text,integer,text,text,integer,integer,date,time,uuid)'), 'EXECUTE') else false end as service_putus
)
select json_build_object(
  'bagian', 'metadata',
  'kolom_kasus', (select count(*) from kolom),
  'indeks_pembatalan_terbuka_ada', exists(select 1 from indeks),
  'fungsi_batal_ada', f.batal_ada,
  'fungsi_putus_ada', f.putus_ada,
  'anon_boleh_batal', f.anon_batal,
  'authenticated_boleh_batal', f.auth_batal,
  'service_boleh_batal', f.service_batal,
  'anon_boleh_putus', f.anon_putus,
  'authenticated_boleh_putus', f.auth_putus,
  'service_boleh_putus', f.service_putus
)::text as hasil
from fungsi f;

with revisi as (
  select r.id, r.pesanan_id, r.status, p.status as status_pesanan
  from public.revisi_pesanan r
  join public.pesanan p on p.toko_id = r.toko_id and p.id = r.pesanan_id
  where r.status = 'diusulkan'
),
kasus as (
  select k.id, k.pesanan_id, k.dibuat_pada
  from public.kasus_pesanan k
  where k.jenis = 'pembatalan' and k.status = 'terbuka'
),
ganda as (
  select pesanan_id
  from kasus
  group by pesanan_id
  having count(*) > 1
)
select json_build_object(
  'bagian', 'agregat',
  'revisi_terbuka', (select count(*) from revisi),
  'revisi_terbuka_pesanan_bukan_menunggu', (select count(*) from revisi where status_pesanan <> 'menunggu'),
  'kasus_pembatalan_terbuka', (select count(*) from kasus),
  'pesanan_dengan_kasus_pembatalan_ganda', (select count(*) from ganda),
  'pesanan_dibatalkan_dengan_refund_pembatalan', (
    select count(distinct r.pesanan_id) from public.refund r
    where r.alasan like 'pembatalan:%' and r.status in ('menunggu_bukti', 'tercatat')
  ),
  'refund_pembatalan_menunggu_bukti', (
    select count(*) from public.refund where alasan like 'pembatalan:%' and status = 'menunggu_bukti'
  ),
  'refund_pembatalan_tercatat', (
    select count(*) from public.refund where alasan like 'pembatalan:%' and status = 'tercatat'
  ),
  'total_nominal_refund_pembatalan', (
    select coalesce(sum(nominal), 0) from public.refund
    where alasan like 'pembatalan:%' and status in ('menunggu_bukti', 'tercatat')
  )
)::text as hasil;

with pembatalan as (
  select status, count(*) as jumlah
  from public.pesanan
  where status = 'dibatalkan' and alasan_batal is not null
    and alasan_batal not in ('waktu_habis', 'instruksi_gagal')
  group by status
)
select json_build_object(
  'bagian', 'pembatalan_manual',
  'jumlah', coalesce((select sum(jumlah) from pembatalan), 0),
  'tanpa_dibatalkan_pada', (
    select count(*) from public.pesanan
    where status = 'dibatalkan' and alasan_batal is not null
      and alasan_batal not in ('waktu_habis', 'instruksi_gagal') and dibatalkan_pada is null
  ),
  'masih_nota_terkirim', (
    select count(*) from public.pesanan
    where status = 'dibatalkan' and alasan_batal is not null
      and alasan_batal not in ('waktu_habis', 'instruksi_gagal') and nota_terkirim
  )
)::text as hasil;
