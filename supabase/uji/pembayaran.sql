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

begin;
set local role service_role;
do $$
declare
  a uuid := (select id from toko where slug = 'uji-1');
  p pesanan := (select x from pesanan x where toko_id = a order by dibuat_pada limit 1);
  pembeli uuid;
  antar uuid;
  barang produk;
  isi text := format('insert into bukti_bayar(toko_id,pelanggan_id,pesanan_id,foto,sidik,nomor_referensi,status) values (%L,%L,%L,''f'',',
    a, p.pelanggan_id, p.id);
begin
  perform pg_temp.harus_gagal(format('update toko set cara_bayar=''di_muka'' where id=%L', a), '23514');
  update toko set cara_bayar = 'di_muka', rekening = 'BCA 1', langkah_dilewati = array['bayar'] where id = a;
  perform pg_temp.harus_gagal(format('update toko set rekening='''' where id=%L', a), '23514');

  execute isi || quote_literal(repeat('a', 64)) || ',''R1'',''tidak_cocok'')';
  execute isi || quote_literal(repeat('a', 64)) || ',''R1'',''cocok'')';
  perform pg_temp.harus_gagal(isi || quote_literal(repeat('b', 64)) || ',''R2'',''cocok'')', '23505');
  perform pg_temp.harus_gagal(format('update bukti_bayar set sidik=repeat(''d'',64) where toko_id=%L', a), '42501');
  update bukti_bayar set status = 'tidak_cocok' where pesanan_id = p.id and status = 'cocok';
  execute isi || quote_literal(repeat('a', 64)) || ',''R1'',''cocok'')';
  perform pg_temp.harus_gagal(replace(isi, a::text, (select id::text from toko where slug = 'uji-2'))
    || quote_literal(repeat('c', 64)) || ',null,''tidak_cocok'')', '23503');

  perform pg_temp.harus_gagal(format('update pesanan set jam_ambil=''13:00'' where id=%L', p.id), 'status_tidak_sesuai');
  insert into pelanggan(toko_id, kanal, id_kanal) values (a, 'instagram', 'antar') returning id into pembeli;
  insert into produk(toko_id, nama, harga, cara_jual, stok) values (a, 'Kue antar', 50000, 'siap', 2) returning * into barang;
  update toko set ongkir = 10000 where id = a;
  perform pg_temp.harus_gagal(format('insert into pesanan(toko_id,pelanggan_id,tanggal_ambil,total,cara_terima) values (%L,%L,current_date+5,1,''antar'')', a, pembeli), '23514');
  perform pg_temp.harus_gagal(format('insert into pesanan(toko_id,pelanggan_id,tanggal_ambil,total,ongkir) values (%L,%L,current_date+5,1,1)', a, pembeli), '23514');
  insert into pesanan(toko_id, pelanggan_id, tanggal_ambil, jam_ambil, cara_terima, alamat_antar, ongkir, total)
    values (a, pembeli, current_date + 5, '13:00', 'antar', 'Jalan Uji 1', 10000, barang.harga) returning id into antar;
  insert into pesanan_item(pesanan_id, produk_id, jumlah) values (antar, barang.id, 1);
  perform pg_temp.harus_gagal(format('update pesanan set status=''menunggu'' where id=%L', antar), 'masukan_tidak_valid');
  update pesanan set total = barang.harga + 10000 where id = antar;
  update pesanan set status = 'menunggu' where id = antar;
  perform pg_temp.harus_gagal(format('update pesanan set ongkir=0, total=total-10000 where id=%L', antar), 'status_tidak_sesuai');
  perform public.setujui_pesanan(a, antar);

  perform pg_temp.harus_gagal(format('select pemicu_sah(%L)', 'x'), '22P02');
  assert pemicu_sah((select kunci from private.pemicu)) and not pemicu_sah(gen_random_uuid());

  update produk set stok = 3 where id = barang.id;
  for urutan in 1..2 loop
    insert into pelanggan(toko_id, kanal, id_kanal) values (a, 'web', 'tahan-' || urutan) returning id into pembeli;
    insert into pesanan(toko_id, pelanggan_id, tanggal_ambil, total) values (a, pembeli, current_date + 5, 100000) returning id into antar;
    insert into pesanan_item(pesanan_id, produk_id, jumlah) values (antar, barang.id, 2);
    if urutan = 1 then
      update pesanan set status = 'menunggu' where id = antar;
      assert (select jumlah = 2 from stok_ditahan(a) where produk_id = barang.id), 'stok harus ditahan';
      assert not exists (select 1 from batalkan_kedaluwarsa()), 'pesanan baru tidak boleh batal';
    else
      perform pg_temp.harus_gagal(format('update pesanan set status=''menunggu'' where id=%L', antar), 'stok_kurang');
    end if;
  end loop;

  insert into langganan_notifikasi(toko_id, endpoint, p256dh, auth) values (a, 'https://uji', 'k', 'a');
  insert into langganan_notifikasi(toko_id, endpoint, p256dh, auth)
    values ((select id from toko where slug = 'uji-2'), 'https://uji', 'k', 'a')
    on conflict (endpoint) do update set toko_id = excluded.toko_id;
  assert (select count(*) = 1 from langganan_notifikasi);
end;
$$;
set local role anon;
select pg_temp.harus_gagal('select * from bukti_bayar', '42501');
select pg_temp.harus_gagal('select * from langganan_notifikasi', '42501');
set local role authenticated;
select pg_temp.harus_gagal('select * from langganan_notifikasi', '42501');
do $$
begin
  assert (select count(*) = 0 from bukti_bayar), 'bukti terlihat tanpa login';
  perform set_config('request.jwt.claim.sub', (select '00000000-0000-0000-0000-000000000001'), true);
  assert (select count(*) = 3 from bukti_bayar), 'pemilik harus melihat buktinya';
  perform set_config('request.jwt.claim.sub', (select '00000000-0000-0000-0000-000000000002'), true);
  assert (select count(*) = 0 from bukti_bayar), 'toko lain tidak boleh melihat bukti';
end;
$$;
rollback;

begin;
do $$
declare
  a uuid := (select id from toko where slug = 'uji-1');
  barang produk;
  pembeli uuid;
  telat uuid[];
  baru uuid;
begin
  update toko set cara_bayar = 'di_muka', rekening = 'BCA 1' where id = a;
  insert into produk(toko_id, nama, harga, cara_jual, stok) values (a, 'Kue telat', 50000, 'siap', 2) returning * into barang;
  for urutan in 1..2 loop
    insert into pelanggan(toko_id, kanal, id_kanal) values (a, 'web', 'telat-' || urutan) returning id into pembeli;
    insert into pesanan(toko_id, pelanggan_id, tanggal_ambil, total) values (a, pembeli, current_date + 5, 50000) returning id into baru;
    insert into pesanan_item(pesanan_id, produk_id, jumlah) values (baru, barang.id, 1);
    update pesanan set status = 'menunggu' where id = baru;
    telat := telat || baru;
  end loop;
  insert into bukti_bayar(toko_id, pelanggan_id, pesanan_id, foto, sidik, status) values (a, pembeli, baru, 'f', repeat('e', 64), 'tidak_cocok');
  alter table pesanan disable trigger user;
  update pesanan set diajukan_pada = now() - interval '4 hours' where id = any(telat);
  alter table pesanan enable trigger user;
  assert (select jumlah = 1 from stok_ditahan(a) where produk_id = barang.id), 'hanya yang berbukti tetap ditahan';
  assert (select array_agg(x) = telat[1:1] from batalkan_kedaluwarsa() x), 'hanya yang tanpa bukti dibatalkan';
  assert (select status = 'menunggu' from pesanan where id = telat[2]);
end;
$$;
set local role authenticated;
select pg_temp.harus_gagal('select batalkan_kedaluwarsa()', '42501');
select pg_temp.harus_gagal('select * from stok_ditahan(gen_random_uuid())', '42501');
select pg_temp.harus_gagal('select pemicu_sah(gen_random_uuid())', '42501');
rollback;
