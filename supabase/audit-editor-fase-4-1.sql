-- Kuelola Phase 4.1 | Supabase SQL Editor | Salin seluruh isi dan klik Run.
-- Satu kueri SELECT. Hasil hanya metadata dan jumlah agregat, tanpa isi produk atau pesanan.
-- Dibuat dari audit-skema-fase-4-1.sql. Tidak memanggil fungsi penghapusan.
with
audit_riwayat as (
  with riwayat as (
    select case
      when to_regclass('supabase_migrations.schema_migrations') is null then null
      else query_to_xml(
        $q$select version::text as version
             from supabase_migrations.schema_migrations
            where version >= '20261231000000'
            order by version$q$, true, false, '')
    end as xml
  )
  select json_build_object(
    'bagian', 'riwayat',
    'riwayat_tabel_ada', (to_regclass('supabase_migrations.schema_migrations') is not null),
    'versi_14_tercatat', coalesce(xpath_exists('/table/row[version="20270114000000"]', xml), false),
    'versi_15_tercatat', coalesce(xpath_exists('/table/row[version="20270115000000"]', xml), false),
    'versi_16_tercatat', coalesce(xpath_exists('/table/row[version="20270116000000"]', xml), false),
    'versi_tercatat', coalesce(array_to_json(xpath('/table/row/version/text()', xml)::text[]), '[]'::json)
  )::text as hasil
  from riwayat
),
audit_objek as (
  with
  tabel_harapan(skema, nama) as (values
    ('public','toko'), ('public','pengetahuan'), ('public','produk'), ('public','pelanggan'),
    ('public','pesan'), ('public','pesanan'), ('public','pesanan_item'), ('public','tanggal_tutup'),
    ('public','pesan_pendamping'), ('public','jejak_agen'), ('public','langganan_notifikasi'),
    ('public','bukti_bayar'), ('public','pembayaran'), ('public','revisi_pesanan'), ('public','notifikasi'),
    ('public','reservasi'), ('public','refund'), ('public','mutasi_penjualan'), ('public','kasus_pesanan'),
    ('private','akses_dokumen'), ('private','integrasi_instagram'), ('private','operasi'),
    ('private','pekerjaan'), ('private','pemicu'), ('private','riwayat_pesanan'),
    ('private','kuota'), ('private','preferensi_push')
  ),
  tabel as (
    select h.skema, h.nama, to_regclass(h.skema || '.' || h.nama) as oid
    from tabel_harapan h
  ),
  kolom_harapan(skema, tabel, kolom) as (values
    ('public','produk','satuan'), ('public','produk','urutan'), ('public','produk','detail_wajib'),
    ('public','produk','foto_url'), ('public','produk','aktif'), ('public','produk','cara_jual'),
    ('public','toko','minimal_hari_pesan'), ('public','toko','kapasitas_harian'),
    ('public','toko','buka_pukul'), ('public','toko','tutup_pukul'), ('public','toko','hari_buka'),
    ('public','toko','gaya'), ('public','toko','foto_sampul'), ('public','toko','logo_url'),
    ('public','toko','preferensi_push'), ('public','toko','cara_bayar'), ('public','toko','qris_url'),
    ('public','toko','rekening'), ('public','toko','nama_penerima'), ('public','toko','ongkir'),
    ('public','toko','wilayah_antar'), ('public','toko','ig_account_id'),
    ('public','pelanggan','mode_percakapan'), ('public','pelanggan','manual_sampai'),
    ('public','pelanggan','balasan_penjual_pada'), ('public','pesan','toko_id'),
    ('public','pesan','id_pesan_kanal'), ('public','pesan','waktu_kanal'), ('public','pesan','akun_kanal'),
    ('public','langganan_notifikasi','perangkat_id'), ('public','langganan_notifikasi','aktif'),
    ('private','preferensi_push','diizinkan'), ('private','preferensi_push','versi'),
    ('public','refund','status'), ('public','revisi_pesanan','versi_dasar'),
    ('public','revisi_pesanan','rincian'), ('public','pembayaran','dana_diterima'),
    ('public','mutasi_penjualan','jenis'), ('public','mutasi_penjualan','nilai'),
    ('public','kasus_pesanan','status')
  ),
  kolom as (
    select h.skema, h.tabel, h.kolom,
      exists (
        select 1 from information_schema.columns c
        where c.table_schema = h.skema and c.table_name = h.tabel and c.column_name = h.kolom
      ) as ada
    from kolom_harapan h
  ),
  fungsi_harapan(nama) as (values
    ('simpan_draf_v2'), ('ajukan_pesanan_v2'), ('revisi_pesanan_v2'), ('setujui_pesanan_v2'),
    ('catat_instruksi_v2'), ('terima_bukti_v2'), ('nilai_bukti_v2'), ('putuskan_pesanan_v2'),
    ('catat_refund_v2'), ('kedaluwarsakan_v2'), ('hapus_produk_permanen'), ('hapus_toko_permanen'),
    ('stok_ditahan'), ('pemicu_sah'), ('antre_nota_v2'), ('atur_push_v3'), ('catat_perlu_dibalas_v3'),
    ('eskalasi_bukti_macet_v2'), ('hasil_kiriman_v2'), ('klaim_kiriman_v2'), ('nota_sah_v2'),
    ('pakai_kuota'), ('tangani_kiriman_v2'), ('tinjau_foto_v2'), ('tutup_percakapan_v3')
  ),
  fungsi as (
    select h.nama,
      exists (
        select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = h.nama
      ) as ada
    from fungsi_harapan h
  )
  select json_build_object(
    'bagian', 'objek',
    'tabel_hilang', coalesce((
      select json_agg(skema || '.' || nama order by skema, nama) from tabel where oid is null
    ), '[]'::json),
    'tabel_public_tanpa_rls', coalesce((
      select json_agg(t.skema || '.' || t.nama order by t.nama)
      from tabel t join pg_class c on c.oid = t.oid
      where t.skema = 'public' and c.relkind in ('r','p') and not c.relrowsecurity
    ), '[]'::json),
    'tabel_public_hak_anon', coalesce((
      select json_agg(t.skema || '.' || t.nama order by t.nama)
      from tabel t
      where t.skema = 'public' and t.oid is not null
        and case when t.oid is not null then has_table_privilege('anon', t.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE') else false end
    ), '[]'::json),
    'tabel_public_hak_auth_aneh', coalesce((
      select json_agg(t.skema || '.' || t.nama order by t.nama)
      from tabel t
      where t.skema = 'public' and t.oid is not null
        and has_table_privilege('authenticated', t.oid, 'INSERT,UPDATE,DELETE,TRUNCATE')
    ), '[]'::json),
    'kolom_kritis_hilang', coalesce((
      select json_agg(skema || '.' || tabel || '.' || kolom order by skema, tabel, kolom)
      from kolom where not ada
    ), '[]'::json),
    'fungsi_public_hilang', coalesce((
      select json_agg(nama order by nama) from fungsi where not ada
    ), '[]'::json)
  )::text as hasil
),
audit_fungsi_hapus as (
  with target(nama, sig) as (values
    ('hapus_toko_permanen', 'public.hapus_toko_permanen(uuid)'),
    ('hapus_produk_permanen', 'public.hapus_produk_permanen(uuid,uuid)')
  ),
  rinci as (
    select t.nama, t.sig,
      p.oid is not null as ada,
      case when p.oid is null then null else p.prosecdef end as security_definer,
      case when p.oid is null then null else p.proconfig end as proconfig,
      case when p.oid is null then null else has_function_privilege('service_role', p.oid, 'EXECUTE') end as service_role,
      case when p.oid is null then null else has_function_privilege('authenticated', p.oid, 'EXECUTE') end as authenticated,
      case when p.oid is null then null else has_function_privilege('anon', p.oid, 'EXECUTE') end as anon,
      case when p.oid is null then null else p.prosrc like '%menunggu_bukti%' end as cek_refund_menunggu_bukti,
      case when p.oid is null then null else p.prosrc like '%masih_ada_pesanan_aktif%' end as cek_pesanan_aktif,
      case when p.oid is null then null else p.prosrc like '%app.revisi_pesanan%' end as pakai_izin_revisi_pesanan
    from target t
    left join pg_proc p on p.oid = to_regprocedure(t.sig)
  )
  select json_build_object(
    'bagian', 'fungsi_hapus',
    'rincian', json_agg(json_build_object(
      'fungsi', nama,
      'tanda_tangan', sig,
      'ada', ada,
      'security_definer', security_definer,
      'proconfig', proconfig,
      'service_role', service_role,
      'authenticated', authenticated,
      'anon', anon,
      'cek_refund_menunggu_bukti', cek_refund_menunggu_bukti,
      'cek_pesanan_aktif', cek_pesanan_aktif,
      'pakai_izin_revisi_pesanan', pakai_izin_revisi_pesanan
    ) order by nama)
  )::text as hasil
  from rinci
),
audit_satuan as (
  with kolom as (
    select exists(
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'produk' and column_name = 'satuan'
    ) as ada
  ),
  detail as (
    select data_type, is_nullable, column_default
    from information_schema.columns
    where table_schema = 'public' and table_name = 'produk' and column_name = 'satuan'
  ),
  kendala as (
    select coalesce(json_agg(json_build_object(
      'nama', c.conname,
      'definisi', pg_get_constraintdef(c.oid),
      'tervalidasi', c.convalidated
    ) order by c.conname), '[]'::json) as daftar
    from pg_constraint c
    where c.conrelid = to_regclass('public.produk') and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%satuan%'
  ),
  data as (
    select count(*) as total,
      count(*) filter (where (to_jsonb(p) ->> 'satuan') is null) as nilai_null,
      count(*) filter (where (to_jsonb(p) ->> 'satuan') = '') as nilai_kosong,
      count(*) filter (where char_length(to_jsonb(p) ->> 'satuan') > 20) as nilai_lebih_20,
      max(char_length(to_jsonb(p) ->> 'satuan')) as panjang_maks
    from public.produk p, kolom
    where kolom.ada
  )
  select json_build_object(
    'bagian', 'satuan',
    'ada', (select ada from kolom),
    'tipe', (select data_type from detail),
    'nullable', (select is_nullable from detail),
    'default', (select column_default from detail),
    'constraint_satuan', (select daftar from kendala),
    'urutan', json_build_object(
      'ada', exists(
        select 1 from information_schema.columns
        where table_schema = 'public' and table_name = 'produk' and column_name = 'urutan'
      ),
      'tipe', (select data_type from information_schema.columns
        where table_schema = 'public' and table_name = 'produk' and column_name = 'urutan'),
      'nullable', (select is_nullable from information_schema.columns
        where table_schema = 'public' and table_name = 'produk' and column_name = 'urutan'),
      'default', (select column_default from information_schema.columns
        where table_schema = 'public' and table_name = 'produk' and column_name = 'urutan')
    ),
    'data', case when (select ada from kolom) then (
      select json_build_object(
        'total_produk', total,
        'satuan_null', nilai_null,
        'satuan_kosong', nilai_kosong,
        'satuan_lebih_20', nilai_lebih_20,
        'panjang_maks', panjang_maks
      ) from data
    ) else null end
  )::text as hasil
)
select 1 as no, 'riwayat' as bagian, hasil from audit_riwayat
union all
select 2 as no, 'objek' as bagian, hasil from audit_objek
union all
select 3 as no, 'fungsi_hapus' as bagian, hasil from audit_fungsi_hapus
union all
select 4 as no, 'satuan' as bagian, hasil from audit_satuan
order by no;
