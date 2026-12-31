set role service_role;
do $$
declare
  toko_uji uuid := (select id from toko where slug='uji-1');
  kue uuid;
  tart uuid;
  pembeli uuid;
  pesanan_baru uuid;
  isi jsonb;
  urutan integer;
begin
  insert into produk(toko_id,nama,harga,cara_jual,stok)
    values (toko_uji,'Siap paralel',100,'siap',5) returning id into kue;
  insert into produk(toko_id,nama,harga,cara_jual)
    values (toko_uji,'PO paralel',150,'preorder') returning id into tart;
  for urutan in 1..4 loop
    insert into pelanggan(toko_id,kanal,id_kanal) values (toko_uji,'web','paralel-'||urutan)
      returning id into pembeli;
    isi := jsonb_build_array(jsonb_build_object('produk_id',kue,'jumlah',1));
    if urutan = 1 then
      isi := isi || jsonb_build_object('produk_id',kue,'jumlah',2);
    elsif urutan in (2,3) then
      isi := isi || jsonb_build_object('produk_id',tart,'jumlah',1)
                 || jsonb_build_object('produk_id',tart,'jumlah',1);
    else
      isi := isi || jsonb_build_object('produk_id',kue,'jumlah',1);
    end if;
    pesanan_baru := private.simpan_draf(toko_uji,pembeli,current_date+7,'paralel-'||urutan,isi);
    update pesanan set status='menunggu' where id=pesanan_baru;
  end loop;
end;
$$;
reset role;
