-- Menghapus akun uji (email jl-test-...@example.com) beserta tokonya. Jalankan di SQL Editor sebelum demo.
begin;

create temporary table toko_uji on commit drop as
select t.id, t.pemilik_id from public.toko t
join auth.users u on u.id = t.pemilik_id
where u.email like 'jl-test-%@example.com';

alter table public.pesanan_item disable trigger user;

delete from public.jejak_agen where toko_id in (select id from toko_uji);
delete from public.pesan_pendamping where toko_id in (select id from toko_uji);
delete from public.tanggal_tutup where toko_id in (select id from toko_uji);
delete from public.bukti_bayar where toko_id in (select id from toko_uji);
delete from public.pesanan_item where pesanan_id in
  (select id from public.pesanan where toko_id in (select id from toko_uji));
delete from public.pesanan where toko_id in (select id from toko_uji);
delete from public.pesan where pelanggan_id in
  (select id from public.pelanggan where toko_id in (select id from toko_uji));
delete from public.pelanggan where toko_id in (select id from toko_uji);
delete from public.produk where toko_id in (select id from toko_uji);
delete from public.pengetahuan where toko_id in (select id from toko_uji);
delete from public.toko where id in (select id from toko_uji);
delete from auth.users where id in (select pemilik_id from toko_uji);

alter table public.pesanan_item enable trigger user;

commit;
