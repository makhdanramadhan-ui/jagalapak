-- Khusus klaster uji. Skenario 1 berhenti setelah COMMIT terima_bukti.
-- Skenario 2 sudah dinilai. Skenario 3 toko berbeda dan bukti masih baru.
create temp table contoh_macet (n int primary key, toko uuid, pelanggan uuid, produk uuid, pesanan uuid, bukti uuid);
begin;
do $$
declare
  pemilik uuid; t uuid; c uuid; prod uuid; p uuid; m uuid; hasil jsonb;
begin
  for i in 1..3 loop
    pemilik := gen_random_uuid();
    insert into auth.users(id) values(pemilik);
    update public.toko set nama='Toko Bukti',slug='bukti-'||i,deskripsi='uji',alamat='Kota',
      jam_buka='08.00-17.00',minimal_hari_pesan=1,kapasitas_harian=1,
      cara_bayar='di_muka',rekening='BCA 123',nama_penerima='Uji'
      where pemilik_id=pemilik returning id into t;
    insert into public.produk(toko_id,nama,harga,cara_jual,stok) values(t,'Bolu',50000,'siap',10) returning id into prod;
    update public.toko set status='aktif' where id=t;
    insert into public.pelanggan(toko_id,kanal,id_kanal) values(t,'web','pembeli') returning id into c;
    hasil:=public.simpan_draf_v2(t,c,'agen','d',current_date+3,null,'ambil',null,null,
      jsonb_build_array(jsonb_build_object('produk_id',prod,'jumlah',2,'detail','{}'::jsonb)));
    p:=(hasil->>'id')::uuid;
    perform public.ajukan_pesanan_v2(t,p,'agen','a',1);
    hasil:=public.setujui_pesanan_v2(t,p,'penjual','s',2);
    perform public.catat_instruksi_v2(t,(hasil->'pembayaran'->>'id')::uuid,'server','i',true,now()-interval '4 hours');
    insert into public.pesan(toko_id,pelanggan_id,arah,isi,status_kirim,waktu_kanal,foto_masuk)
      values(t,c,'masuk','Foto','diterima',now()-interval '61 minutes',true) returning id into m;
    hasil:=public.terima_bukti_v2(t,p,'pelanggan:'||c,'foto',4,repeat('a',64),'uji/foto.jpg',m);
    insert into contoh_macet values(i,t,c,prod,p,(hasil->>'bukti_id')::uuid);
  end loop;
end;
$$;
commit;

-- Pemeriksaan awal sebelum dua menit, walaupun tenggat pembayaran sudah lewat.
do $$
declare a contoh_macet; b contoh_macet;
begin
  select * into a from contoh_macet where n=1;
  select * into b from contoh_macet where n=2;
  assert (select status='memeriksa' from public.pembayaran where pesanan_id=a.pesanan);
  assert (select status='belum_dicek' from public.bukti_bayar where id=a.bukti);
  perform public.nilai_bukti_v2(b.toko,b.bukti,'ai','nilai',5,'cocok');
  update public.bukti_bayar set diterima_pada=clock_timestamp()-interval '90 seconds' where id=a.bukti;
  assert public.eskalasi_bukti_macet_v2()->>'dialihkan'='0';
  perform public.kedaluwarsakan_v2(a.toko,a.pesanan,'cron','awal');
  assert (select status='memeriksa' from public.pembayaran where pesanan_id=a.pesanan);
  assert not exists(select from public.notifikasi where pesanan_id=a.pesanan and kategori='periksa_bukti' and perlu_tindakan);
end;
$$;

update public.bukti_bayar set diterima_pada=clock_timestamp()-interval '121 seconds'
  where id in (select bukti from contoh_macet where n in (1,2));

do $$
declare a contoh_macet; b contoh_macet; c contoh_macet;
begin
  select * into a from contoh_macet where n=1;
  select * into b from contoh_macet where n=2;
  select * into c from contoh_macet where n=3;
  assert public.eskalasi_bukti_macet_v2()->>'dialihkan'='1';
  assert public.eskalasi_bukti_macet_v2()->>'dialihkan'='0';
  assert not has_function_privilege('anon','public.eskalasi_bukti_macet_v2()','execute');
  assert not has_function_privilege('authenticated','public.eskalasi_bukti_macet_v2()','execute');
  assert has_function_privilege('service_role','public.eskalasi_bukti_macet_v2()','execute');
  perform public.kedaluwarsakan_v2(a.toko,a.pesanan,'cron','sesudah');
  assert (select status='perlu_cek' and lunas_pada is null from public.pembayaran where pesanan_id=a.pesanan),
    'Bukti masih memeriksa sesudah 121 detik tanpa penilaian';
  assert (select status='disetujui' and versi=6 from public.pesanan where id=a.pesanan);
  assert (select status='belum_dicek' and foto='uji/foto.jpg' and nomor_percobaan=1 from public.bukti_bayar where id=a.bukti);
  assert (select status='ditahan' and jumlah=2 from public.reservasi where pesanan_id=a.pesanan);
  assert (select stok=10 from public.produk where id=a.produk);
  assert (select perlu_dibalas from public.pelanggan where id=a.pelanggan);
  assert (select count(*)=1 from public.notifikasi where pesanan_id=a.pesanan and kategori='periksa_bukti'
    and perlu_tindakan and selesai_pada is null);
  assert (select count(*)=1 from public.kasus_pesanan where pesanan_id=a.pesanan and status='terbuka');
  begin
    perform public.nilai_bukti_v2(a.toko,a.bukti,'ai','terlambat',5,'cocok');
    raise exception 'Hasil lama menimpa keputusan';
  exception when raise_exception then
    if sqlerrm<>'versi_berubah' then raise; end if;
  end;
  assert (select status='diproses' from public.pesanan where id=b.pesanan);
  assert (select stok=8 from public.produk where id=b.produk);
  assert (select status='memeriksa' from public.pembayaran where pesanan_id=c.pesanan);
  assert not exists(select from public.notifikasi where toko_id in (b.toko,c.toko) and kategori='periksa_bukti' and perlu_tindakan);
  assert not exists(select from public.mutasi_penjualan where toko_id in (a.toko,b.toko,c.toko));
end;
$$;
