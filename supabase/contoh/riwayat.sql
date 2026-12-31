-- Riwayat fiktif 30 hari dan pesanan mendatang untuk toko contoh Kue Bunda. Jalankan sekali di SQL Editor setelah isi.mjs.
begin;

do $$
declare
  v_toko uuid;
  v_pelanggan uuid;
  v_pesanan uuid;
  v_kue public.produk;
  v_hari date;
  v_jumlah integer;
  v_antar boolean;
  v_jam time;
begin
  select id into strict v_toko from public.toko where slug = 'kue-bunda';
  if exists (select 1 from public.pelanggan where toko_id = v_toko and id_kanal like 'contoh-%') then
    raise exception 'Riwayat contoh sudah ada';
  end if;

  alter table public.pesanan disable trigger user;
  alter table public.pesanan_item disable trigger user;

  for i in 1..30 loop
    v_hari := (now() at time zone 'Asia/Jakarta')::date - i;
    for j in 1..(1 + (i * 7 + extract(dow from v_hari)::integer * 3) % 4) loop
      insert into public.pelanggan (toko_id, kanal, id_kanal, nama)
      values (v_toko, 'web', format('contoh-%s-%s', i, j),
              (array['Sari', 'Dita', 'Wulan', 'Bu Yanti', 'Rizky', 'Pak Hadi', 'Nisa'])[1 + (i * 3 + j) % 7])
      returning id into v_pelanggan;

      select * into strict v_kue from public.produk
      where toko_id = v_toko order by nama offset (i + j * j) % 4 limit 1;
      v_jumlah := 1 + (i + j) % 3;
      v_antar := (i + j) % 3 = 0;
      v_jam := time '09:00' + ((i * 5 + j * 3) % 15) * interval '30 minutes';

      insert into public.pesanan (toko_id, pelanggan_id, status, tanggal_ambil, jam_ambil, cara_terima, alamat_antar, ongkir, total, nota_terkirim,
                                  dibuat_pada, diputuskan_pada)
      values (v_toko, v_pelanggan, 'selesai', v_hari, v_jam, case when v_antar then 'antar' else 'ambil' end,
              case when v_antar then 'Jalan Contoh ' || i || ', Dramaga' end, case when v_antar then 10000 else 0 end,
              v_kue.harga * v_jumlah + case when v_antar then 10000 else 0 end, true,
              (v_hari + time '09:00') at time zone 'Asia/Jakarta' + j * interval '50 minutes',
              (v_hari + time '09:10') at time zone 'Asia/Jakarta' + j * interval '50 minutes')
      returning id into v_pesanan;

      insert into public.pesanan_item (pesanan_id, produk_id, nama_produk, harga_satuan, cara_jual, jumlah, detail)
      values (v_pesanan, v_kue.id, v_kue.nama, v_kue.harga, v_kue.cara_jual, v_jumlah,
              case when v_kue.nama like 'Kue Ulang%' then '{"tulisan di kue": "Selamat Ulang Tahun"}'::jsonb
                   when v_kue.nama like 'Cupcake%' then '{"warna krim": "merah muda"}'::jsonb
                   else '{}'::jsonb end);
    end loop;
  end loop;

  for i in 1..9 loop
    v_hari := (now() at time zone 'Asia/Jakarta')::date + i;
    continue when extract(dow from v_hari) = 0;
    v_antar := i % 2 = 0;
    insert into public.pelanggan (toko_id, kanal, id_kanal, nama)
    values (v_toko, 'web', format('contoh-nanti-%s', i),
            (array['Sari', 'Dita', 'Wulan', 'Bu Yanti', 'Rizky', 'Pak Hadi', 'Nisa'])[1 + i % 7])
    returning id into v_pelanggan;
    select * into strict v_kue from public.produk where toko_id = v_toko order by nama offset i % 4 limit 1;
    insert into public.pesanan (toko_id, pelanggan_id, status, tanggal_ambil, jam_ambil, cara_terima, alamat_antar,
                                ongkir, total, nota_terkirim, diputuskan_pada)
    values (v_toko, v_pelanggan, 'disetujui', v_hari, time '09:00' + (i % 8) * interval '1 hour',
            case when v_antar then 'antar' else 'ambil' end,
            case when v_antar then 'Jalan Contoh ' || i || ', Dramaga' end, case when v_antar then 10000 else 0 end,
            v_kue.harga + case when v_antar then 10000 else 0 end, true, now())
    returning id into v_pesanan;
    insert into public.pesanan_item (pesanan_id, produk_id, nama_produk, harga_satuan, cara_jual, jumlah, detail)
    values (v_pesanan, v_kue.id, v_kue.nama, v_kue.harga, v_kue.cara_jual, 1,
            case when v_kue.nama like 'Kue Ulang%' then '{"tulisan di kue": "Selamat Ulang Tahun"}'::jsonb
                 when v_kue.nama like 'Cupcake%' then '{"warna krim": "merah muda"}'::jsonb
                 else '{}'::jsonb end);
  end loop;

  alter table public.pesanan enable trigger user;
  alter table public.pesanan_item enable trigger user;
end;
$$;

commit;
