-- Pemeriksaan baca-saja setelah migrasi. Tidak membaca isi tabel pelanggan atau pesanan.
with tabel(nama) as (
  values ('toko'),('pengetahuan'),('produk'),('pelanggan'),('pesan'),('pesanan'),
         ('pesanan_item'),('tanggal_tutup'),('pesan_pendamping'),('jejak_agen'),('bukti_bayar')
), objek as (
  select nama, to_regclass('public.' || nama) as oid from tabel
), rpc as (
  select to_regprocedure(nama) as oid from (values
    ('public.setujui_pesanan(uuid,uuid)'), ('public.pakai_kuota(text,integer,integer)')
  ) as fungsi(nama)
)
select
  (select count(*) = 11 from objek where oid is not null)
    and to_regclass('public.langganan_notifikasi') is not null as tabel_lengkap,
  (select count(*) = 105 from information_schema.columns
    where table_schema='public' and table_name in (select nama from tabel)) as kolom_lengkap,
  (select count(*) = 11 from objek o join pg_class c on o.oid=c.oid where c.relrowsecurity
    and not has_table_privilege('anon',c.oid,'select,insert,update,delete,truncate')
    and has_table_privilege('authenticated',c.oid,'select')
    and not has_table_privilege('authenticated',c.oid,'insert,update,delete,truncate')
    and exists (select 1 from pg_policy where polrelid=c.oid and polname='baca_milik_sendiri')
  ) as akses_tabel,
  (select count(*) = 2 from rpc where has_function_privilege('service_role',oid,'execute')
    and not has_function_privilege('authenticated',oid,'execute')
    and not has_function_privilege('anon',oid,'execute')) as akses_rpc,
  exists (select 1 from pg_trigger where tgrelid='auth.users'::regclass
    and tgname='buat_toko' and tgenabled in ('O','A')) as trigger_akun,
  (select array_agg(tablename::text order by tablename) = array['pelanggan','pesanan']
    from pg_publication_tables where pubname='supabase_realtime'
      and schemaname='public' and tablename in (select nama from tabel)) as realtime,
  exists (select 1 from storage.buckets where id='bukti' and not public) and
  exists (select 1 from storage.buckets where id='foto' and public and file_size_limit=4194304
    and allowed_mime_types @> array['image/jpeg','image/png','image/webp']
    and cardinality(allowed_mime_types)=3) as bucket_foto;
