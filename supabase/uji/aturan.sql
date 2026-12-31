-- Fixture khusus klaster sementara. Jalankan lewat jalankan.mjs.
set plpgsql.check_asserts = on;
create function pg_temp.harus_gagal(perintah text, alasan text) returns void
language plpgsql as $$
begin
  begin
    execute perintah;
  exception when others then
    if sqlstate = alasan or sqlerrm = alasan then return; end if;
    raise;
  end;
  raise exception 'Perintah lolos, semestinya %: %', alasan, perintah;
end;
$$;

set role supabase_auth_admin;
insert into auth.users values
  ('00000000-0000-0000-0000-000000000001'), ('00000000-0000-0000-0000-000000000002');
reset role;
insert into storage.objects values ('foto');
do $$
begin
  assert (select count(*) = 2 from public.toko where status = 'persiapan' and nama is null);
  assert (select array_agg(tablename order by tablename)::text = '{pelanggan,pesanan}'
    from pg_publication_tables where pubname='supabase_realtime');
  assert (select public and file_size_limit = 4194304 and
    allowed_mime_types = array['image/jpeg','image/png','image/webp'] from storage.buckets where id='foto');
  assert (select count(*) = 12 from pg_tables where schemaname = 'public' and rowsecurity);
  assert not has_schema_privilege('authenticated','private','usage');
  assert not has_schema_privilege('anon','private','usage');
  assert not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname in ('private','public')
      and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
  );
end;
$$;

set role service_role;
select pg_temp.harus_gagal('update toko set status = ''aktif''', 'persiapan_belum_lengkap');
select pg_temp.harus_gagal('update toko set nama = '' ''', '23514');
update toko set nama = 'Toko Uji', slug = 'uji-' || right(pemilik_id::text, 1),
  minimal_hari_pesan = 1, kapasitas_harian = 1;
insert into produk(toko_id, nama, harga, cara_jual, stok)
  select id, 'Bolu', 100, 'siap', 5 from toko;
update toko set status='aktif' where slug='uji-1';
select pg_temp.harus_gagal('update toko set slug = ''ganti'' where status = ''aktif''', 'status_tidak_sesuai');
select pg_temp.harus_gagal('update toko set status = ''persiapan''', 'status_tidak_sesuai');
insert into pengetahuan(toko_id,topik,isi) select id, ' DP ', 'awal' from toko;
insert into pengetahuan(toko_id,topik,isi) select id, 'dp', 'baru' from toko
  on conflict (toko_id,topik) do update set isi=excluded.isi;
insert into pelanggan(toko_id,kanal,id_kanal) select id,'web','sama' from toko;
insert into pesan(pelanggan_id,arah,isi,status_kirim) select id,'masuk','pesan','diterima' from pelanggan;
insert into pesan_pendamping(toko_id,dari,isi) select id,'agen','halo' from toko;
insert into tanggal_tutup(toko_id,tanggal) select id,current_date+10 from toko;
insert into pesanan(toko_id,pelanggan_id,tanggal_ambil,total)
  select toko_id,id,current_date+3,100 from pelanggan;
insert into pesanan_item(pesanan_id,produk_id,jumlah,harga_satuan)
  select p.id,b.id,1,1 from pesanan p join produk b using(toko_id);
insert into jejak_agen(toko_id,agen,pelanggan_id,pesanan_id,alat,masukan,hasil,durasi_ms)
  select toko_id,'toko',pelanggan_id,id,'uji','{}','{}',1 from pesanan;
reset role;

do $$
declare
  akun uuid;
  tabel text;
  terlihat integer;
  milik_sendiri boolean;
  syarat text;
begin
  for akun in select id from auth.users loop
    perform set_config('request.jwt.claim.sub', akun::text, true);
    for tabel in select tablename from pg_tables where schemaname='public'
      and tablename not in ('bukti_bayar', 'langganan_notifikasi') loop
      assert not has_table_privilege('anon', 'public.'||tabel, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE');
      assert not has_table_privilege('authenticated','public.'||tabel,'INSERT,UPDATE,DELETE,TRUNCATE');
      syarat := case tabel
        when 'toko' then 'pemilik_id = auth.uid()'
        when 'pesan' then 'pelanggan_id in (select id from pelanggan)'
        when 'pesanan_item' then 'pesanan_id in (select id from pesanan)'
        else 'toko_id in (select id from toko)' end;
      set local role authenticated;
      execute format('select count(*),bool_and(%s) from public.%I',syarat,tabel)
        into terlihat, milik_sendiri;
      assert terlihat = 1 and milik_sendiri, tabel;
      reset role;
    end loop;
  end loop;
end;
$$;
set role anon;
select pg_temp.harus_gagal('select * from produk', '42501');
select pg_temp.harus_gagal('select setujui_pesanan(null,null)', '42501');
select pg_temp.harus_gagal('select pakai_kuota(''u'',1,1)', '42501');
set role authenticated;
select pg_temp.harus_gagal('update produk set stok=9','42501');
select pg_temp.harus_gagal('select setujui_pesanan(null,null)', '42501');
select pg_temp.harus_gagal('select pakai_kuota(''u'',1,1)', '42501');
select pg_temp.harus_gagal('select * from private.kuota','42501');
select pg_temp.harus_gagal('insert into storage.objects values (''foto'')', '42501');
do $$ begin assert not exists (select 1 from storage.objects where bucket_id='foto'); end; $$;
reset role;

set role service_role;
do $$
declare
  a uuid := (select id from toko where slug='uji-1');
  b uuid := (select id from toko where slug='uji-2');
  c uuid := (select id from pelanggan where toko_id=a);
  d uuid := (select id from pelanggan where toko_id=b);
  kue uuid := (select id from produk where toko_id=a);
  asing uuid := (select id from produk where toko_id=b);
  p uuid := (select id from pesanan where pelanggan_id=c);
  po uuid;
  isi jsonb;
  hari date := (now() at time zone 'Asia/Jakarta')::date;
  simulasi uuid;
  coba uuid;
begin
  assert (select count(*)=2 from pengetahuan where topik='DP' and pengetahuan.isi='baru');
  assert (select count(*)=2 from pesanan_item where harga_satuan=100 and nama_produk='Bolu');
  assert (select count(*)=2 from pesanan where kode in ('JL-0001','JL-0002'));
  perform pg_temp.harus_gagal(format('select setujui_pesanan(%L,%L)',b,p),'tidak_ditemukan');
  perform pg_temp.harus_gagal(format('update pelanggan set toko_id=%L where id=%L',b,c),'masukan_tidak_valid');
  perform pg_temp.harus_gagal(format('update pesan set pelanggan_id=%L where pelanggan_id=%L',d,c),'masukan_tidak_valid');
  perform pg_temp.harus_gagal(format('insert into pesanan_item(pesanan_id,produk_id,jumlah) values (%L,%L,1)',p,asing),'tidak_ditemukan');
  perform pg_temp.harus_gagal(format('insert into pesanan(toko_id,pelanggan_id,tanggal_ambil,total) values (%L,%L,%L,1)',a,d,hari+3),'23505');
  perform pg_temp.harus_gagal(format('insert into pesanan(toko_id,pelanggan_id,tanggal_ambil,total) values (%L,%L,%L,1)',a,c,hari+3),'23505');
  perform pg_temp.harus_gagal(format('update pesanan set status=''disetujui'' where id=%L',p),'status_tidak_sesuai');
  perform pg_temp.harus_gagal(format('update pesanan set tanggal_ambil=%L where id=%L',hari-1,p),'tanggal_terlalu_dekat');
  perform pg_temp.harus_gagal(format('update pesanan set tanggal_ambil=current_date+10 where id=%L',p),'tanggal_tutup');

  insert into produk(toko_id,nama,harga,cara_jual,detail_wajib)
    values (a,'Tart',200,'preorder','{rasa}') returning id into po;
  perform pg_temp.harus_gagal(format('insert into pesanan_item(pesanan_id,produk_id,jumlah,detail)
    values (%L,%L,1,''{"rasa":123}'')',p,po),'masukan_tidak_valid');
  perform pg_temp.harus_gagal(format('select private.simpan_draf(%L,%L,%L,null,%L)',a,c,hari+3,
    jsonb_build_array(jsonb_build_object('produk_id',kue,'jumlah',21474837))),'masukan_tidak_valid');
  isi := jsonb_build_array(jsonb_build_object('produk_id',kue,'jumlah',2),
                           jsonb_build_object('produk_id',po,'jumlah',1));
  perform pg_temp.harus_gagal(format('select private.simpan_draf(%L,%L,%L,null,%L)',a,c,hari+3,isi),'masukan_tidak_valid');
  assert (select total=100 from pesanan where id=p);
  assert (select count(*)=1 and min(jumlah)=1 from pesanan_item where pesanan_id=p);
  isi := jsonb_set(isi,'{1,detail}','{"rasa":"cokelat"}');
  perform pg_temp.harus_gagal(format('select private.simpan_draf(%L,%L,%L,null,%L)',a,c,hari,isi),'tanggal_terlalu_dekat');
  assert private.simpan_draf(a,c,hari+3,null,isi)=p;
  assert (select total=400 from pesanan where id=p);
  update produk set detail_wajib='{rasa,tulisan}' where id=po;
  perform pg_temp.harus_gagal(format('update pesanan set status=''menunggu'' where id=%L',p),'masukan_tidak_valid');
  update produk set detail_wajib='{rasa}', aktif=false where id=po;
  perform pg_temp.harus_gagal(format('update pesanan set status=''menunggu'' where id=%L',p),'tidak_ditemukan');
  update produk set aktif=true where id=po;
  update pesanan set total=401 where id=p;
  perform pg_temp.harus_gagal(format('update pesanan set status=''menunggu'' where id=%L',p),'masukan_tidak_valid');
  update pesanan set total=400 where id=p;
  delete from pesanan_item where pesanan_id=p;
  perform pg_temp.harus_gagal(format('update pesanan set status=''menunggu'' where id=%L',p),'masukan_tidak_valid');
  perform private.simpan_draf(a,c,hari+3,null,isi);
  update produk set harga=300 where id=po;
  update pesanan set status='menunggu' where id=p;
  assert (select harga_satuan=200 from pesanan_item where pesanan_id=p and produk_id=po);
  perform pg_temp.harus_gagal(format('delete from pesanan_item where pesanan_id=%L',p),'status_tidak_sesuai');
  perform pg_temp.harus_gagal(format('update pesanan set total=0 where id=%L',p),'status_tidak_sesuai');
  update produk set stok=1 where id=kue;
  perform pg_temp.harus_gagal(format('select setujui_pesanan(%L,%L)',a,p),'stok_kurang');
  assert (select status='menunggu' from pesanan where id=p);
  update produk set stok=5 where id=kue;

  insert into pelanggan(toko_id,kanal,id_kanal) values (a,'uji','simulasi') returning id into simulasi;
  coba := private.simpan_draf(a,simulasi,hari+3,null,isi);
  update pesanan set status='menunggu' where id=coba;
  perform setujui_pesanan(a,coba);
  assert (select stok=5 from produk where id=kue);
  perform setujui_pesanan(a,p);
  assert (select stok=3 from produk where id=kue);
  assert (select diputuskan_pada is not null and not nota_terkirim from pesanan where id=p);
  update pesanan set status='selesai' where id=p;
  update pesanan set nota_terkirim=true where id=p;
  perform pg_temp.harus_gagal(format('select private.simpan_draf(%L,%L,%L,null,%L)',a,c,hari+3,isi),'tanggal_penuh');
  perform pg_temp.harus_gagal(format('insert into pesanan(toko_id,pelanggan_id,tanggal_ambil,total) values (%L,%L,%L,1)',b,c,hari+3),'23503');
  perform pg_temp.harus_gagal(format(
    'insert into jejak_agen(toko_id,agen,pelanggan_id,pesanan_id,alat,masukan,hasil,durasi_ms)
      values (%L,''toko'',%L,%L,''uji'',''{}'',''{}'',0)',a,simulasi,p),'23503');
  assert pakai_kuota('a',1,60);
  assert not pakai_kuota('a',1,60);
  assert pakai_kuota('b',1,60);
  update private.kuota set mulai=now()-interval '61 seconds' where kunci='a';
  assert pakai_kuota('a',1,60);
  perform pg_temp.harus_gagal('select pakai_kuota(''a'',0,1)','masukan_tidak_valid');
end;
$$;
reset role;

-- Saat nomor melebihi empat digit, kode tidak boleh terpotong.
alter sequence private.nomor_pesanan restart with 10000;
set role service_role;
do $$
declare
  t uuid := (select id from toko where slug='uji-1');
  c uuid := (select id from pelanggan where toko_id=t and kanal='web');
  k uuid := (select id from produk where toko_id=t and cara_jual='siap');
  p uuid;
begin
  p := private.simpan_draf(t,c,current_date+5,null,
    jsonb_build_array(jsonb_build_object('produk_id',k,'jumlah',1)));
  assert (select kode='JL-10000' from pesanan where id=p);
  update pesanan set status='menunggu' where id=p;
  perform pg_temp.harus_gagal(format('update pesanan set status=''ditolak'' where id=%L',p),'23514');
  update pesanan set status='ditolak', alasan_tolak='Jadwal berubah' where id=p;
  assert (select diputuskan_pada is not null from pesanan where id=p);
  perform pg_temp.harus_gagal(format('update pesanan set status=''menunggu'' where id=%L',p),'status_tidak_sesuai');
  update pesanan set status='dibatalkan' where status='draf';
  perform pg_temp.harus_gagal('update pesanan set status=''draf'' where status=''dibatalkan''','status_tidak_sesuai');
end;
$$;
reset role;
