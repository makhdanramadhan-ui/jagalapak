-- Skenario terisolasi. Setiap transaksi dibatalkan kembali setelah semua asersi.
begin;
do $$
declare
  t uuid; c uuid; roti uuid; pre uuid; idp uuid; m uuid; b uuid; v int;
  d jsonb; hasil jsonb; j jsonb; k int; n int; asal int;
  batas timestamptz := '2026-12-30 11:05:00+07';
  waktu timestamptz;
begin
  insert into auth.users(id) values(gen_random_uuid()) returning id into t;
  update public.toko set nama='Toko RPC',slug='toko-rpc',deskripsi='uji',alamat='Kota',jam_buka='08.00-17.00',
    minimal_hari_pesan=1,kapasitas_harian=1,cara_bayar='di_muka',rekening='BCA 123',nama_penerima='Uji'
    where pemilik_id=t returning id into t;
  insert into public.produk(toko_id,nama,harga,cara_jual,stok)
    values(t,'Roti',1000,'siap',20) returning id into roti;
  insert into public.produk(toko_id,nama,harga,cara_jual,stok)
    values(t,'Tart',1000,'preorder',0) returning id into pre;
  update public.toko set status='aktif' where id=t;
  update private.pekerjaan set status='perlu_cek' where status='siap';
  for k in 1..10 loop
    insert into public.pelanggan(toko_id,kanal,id_kanal) values(t,'web','uji-'||k) returning id into c;
    d:=public.simpan_draf_v2(t,c,'agen','d'||k,current_date+3,null,'ambil',null,null,
      jsonb_build_array(jsonb_build_object('produk_id',case when k=6 then pre else roti end,'jumlah',1,'detail','{}'::jsonb)));
    idp:=(d->>'id')::uuid;
    perform public.ajukan_pesanan_v2(t,idp,'agen','a'||k,1);
    d:=public.setujui_pesanan_v2(t,idp,'penjual','s'||k,2);
    b:=(d->'pembayaran'->>'id')::uuid;
    if k>=8 then
      j:=public.klaim_kiriman_v2();
      assert j->>'toko'=t::text;
      if k=8 then
        update private.pekerjaan set dikunci_sampai=now()-interval '1 minute' where id=(j->>'id')::uuid;
        perform public.klaim_kiriman_v2();
        assert (select galat='tak_pasti' from private.pekerjaan where id=(j->>'id')::uuid);
        assert (public.hasil_kiriman_v2(t,(j->>'id')::uuid,(j->>'sewa')::uuid,'sukses','X',null,null,null)->>'dicatat')='false';
      else
        for n in 1..3 loop
          perform public.hasil_kiriman_v2(t,(j->>'id')::uuid,(j->>'sewa')::uuid,'ditolak','X',null,null,null);
          if n<3 then
            update private.pekerjaan set tersedia_pada=now() where id=(j->>'id')::uuid;
            j:=public.klaim_kiriman_v2();
          end if;
        end loop;
        assert (select status='perlu_cek' and coba=3 from private.pekerjaan where id=(j->>'id')::uuid);
      end if;
      assert (select kedaluwarsa_pada is null from public.pembayaran where id=b);
      assert exists(select from public.notifikasi where pesanan_id=idp and perlu_tindakan);
      if k=10 then
        perform public.tangani_kiriman_v2(t,idp,3,'konfirmasi_tidak_terkirim',gen_random_uuid());
        j:=public.klaim_kiriman_v2();
        perform public.hasil_kiriman_v2(t,(j->>'id')::uuid,(j->>'sewa')::uuid,'sukses','X',null,null,null);
        assert (select status='menunggu_bayar' from public.pembayaran where id=b);
      else
        perform public.tangani_kiriman_v2(t,idp,3,'batalkan',gen_random_uuid());
        assert (select status='dilepas' from public.reservasi where pesanan_id=idp);
      end if;
      continue;
    end if;
    perform public.catat_instruksi_v2(t,b,'server','i'||k,true,
      case when k=4 then clock_timestamp()-interval '10 minutes' else batas-interval '3 hours' end);
    if k in (1,2,3,5,6) then perform public.kedaluwarsakan_v2(t,idp,'cron','x'||k); end if;
    if k=5 then
      select stok into asal from public.produk where id=roti;
      update public.produk set stok=(select coalesce(sum(jumlah),0) from public.reservasi
        where produk_id=roti and status='ditahan') where id=roti;
    elsif k=6 then
      insert into public.reservasi(toko_id,pesanan_id,jenis,tanggal,jumlah,status)
      select t,pesanan_id,'slot',current_date+3,1,'ditahan' from public.pembayaran where toko_id=t and id<>b limit 1;
    end if;
    for n in 1..(case when k=4 then 6 else 1 end) loop
      waktu:=case when k=4 then now() when k=2 then batas when k=3 then batas+interval '1 second'
        else batas-interval '2 seconds' end;
      insert into public.pesan(toko_id,pelanggan_id,arah,isi,status_kirim,waktu_kanal,id_pesan_kanal,foto_masuk)
        values(t,c,'masuk','foto','diterima',waktu,gen_random_uuid()::text,true) returning id into m;
      if k=7 then
        -- Cron masuk setelah pencatatan DM, sebelum AI mengembalikan hasil.
        assert not (public.kedaluwarsakan_v2(t,idp,'cron','selama-unduh')->>'kedaluwarsa')::boolean;
        assert (select status='ditahan' from public.reservasi where pesanan_id=idp);
      end if;
      select versi into v from public.pesanan where id=idp;
      if k=1 then v:=v-1; end if;
      begin
        d:=public.terima_bukti_v2(t,idp,'pelanggan:'||c,gen_random_uuid()::text,v,
          repeat(md5(m::text),2),null,m,null,now());
        assert n<=5;
      exception when raise_exception then
        if n<>6 or sqlerrm<>'status_tidak_sesuai' then raise; end if;
        exit;
      end;
      assert (select dikirim_pada=waktu from public.bukti_bayar where pesan_id=m);
      assert (public.terima_bukti_v2(t,idp,'pelanggan:'||c,gen_random_uuid()::text,v,
        repeat(md5(m::text),2),null,m)->>'duplikat')::boolean;
      if k in (3,5,6) then
        assert (d->>'manual')::boolean;
        assert (select status='dibatalkan' from public.pesanan where id=idp);
        assert exists(select from public.kasus_pesanan where pesanan_id=idp);
        assert (select status='dilepas' from public.reservasi where pesanan_id=idp);
        if k=5 then update public.produk set stok=asal where id=roti; end if;
      else
        hasil:=public.nilai_bukti_v2(t,(d->>'bukti_id')::uuid,'ai',gen_random_uuid()::text,(d->>'versi')::int,
          case when k in (1,2) then 'cocok' else 'tidak_cocok' end);
        if k in (1,2) then
          assert (d->>'dipulihkan')::boolean and hasil->>'pesanan_status'='diproses';
        elsif k=7 or n=5 then
          assert hasil->>'pembayaran_status'='perlu_cek';
          assert (select status='ditahan' from public.reservasi where pesanan_id=idp);
          assert exists(select from public.notifikasi where pesanan_id=idp and perlu_tindakan);
        end if;
      end if;
    end loop;
  end loop;
  assert (select stok=18 from public.produk where id=roti);
  assert not exists(select from public.mutasi_penjualan where toko_id=t);
  assert not has_function_privilege('anon','public.klaim_kiriman_v2()','execute');
  assert not has_function_privilege('authenticated','public.klaim_kiriman_v2()','execute');
end;
$$;
rollback;
