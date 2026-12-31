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
  isi text := format('insert into bukti_bayar(toko_id,pelanggan_id,pesanan_id,foto,sidik,nomor_referensi,status) values (%L,%L,%L,''f'',',
    a, p.pelanggan_id, p.id);
begin
  perform pg_temp.harus_gagal(format('update toko set cara_bayar=''di_muka'' where id=%L', a), '23514');
  update toko set cara_bayar = 'di_muka', rekening = 'BCA 1', langkah_dilewati = array['bayar'] where id = a;
  perform pg_temp.harus_gagal(format('update toko set rekening='''' where id=%L', a), '23514');

  execute isi || quote_literal(repeat('a', 64)) || ',''R1'',''tidak_cocok'')';
  execute isi || quote_literal(repeat('a', 64)) || ',''R1'',''cocok'')';
  perform pg_temp.harus_gagal(isi || quote_literal(repeat('b', 64)) || ',''R2'',''cocok'')', '23505');
  perform pg_temp.harus_gagal(format('update bukti_bayar set status=''cocok'' where toko_id=%L', a), '42501');
  perform pg_temp.harus_gagal(replace(isi, a::text, (select id::text from toko where slug = 'uji-2'))
    || quote_literal(repeat('c', 64)) || ',null,''tidak_cocok'')', '23503');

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
  assert (select count(*) = 2 from bukti_bayar), 'pemilik harus melihat buktinya';
  perform set_config('request.jwt.claim.sub', (select '00000000-0000-0000-0000-000000000002'), true);
  assert (select count(*) = 0 from bukti_bayar), 'toko lain tidak boleh melihat bukti';
end;
$$;
rollback;
