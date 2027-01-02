-- Kuelola | SQL Editor Supabase | Migrasi 13 dan 14
-- Jalankan seluruh berkas sekaligus. Jangan memilih potongan dari dalam fungsi.
-- Skrip memasang dua fungsi dan mengatur izin. Tidak ada panggilan ke fungsi hapus.
-- Definisi toko versi 14 menggantikan versi 13, sehingga hanya versi 14 dipasang.
-- Pemasangan manual ini tidak mengubah riwayat migrasi Supabase CLI.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- 13. Produk

-- Fungsi transaksi untuk menghapus satu produk secara permanen jika belum pernah masuk pesanan atau reservasi.
create or replace function public.hapus_produk_permanen(p_toko_id uuid, p_produk_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ada uuid;
begin
  select id into v_ada
  from public.produk
  where toko_id = p_toko_id and id = p_produk_id
  for update;

  if v_ada is null then
    raise exception 'tidak_ditemukan' using errcode = 'P0002';
  end if;

  if exists (select 1 from public.pesanan_item where produk_id = p_produk_id)
     or exists (select 1 from public.reservasi where toko_id = p_toko_id and produk_id = p_produk_id) then
    raise exception 'status_tidak_sesuai' using errcode = 'P0001';
  end if;

  delete from public.produk where toko_id = p_toko_id and id = p_produk_id;

  return jsonb_build_object('terhapus', true, 'id', p_produk_id);
end;
$$;

revoke all on function public.hapus_produk_permanen(uuid, uuid) from public, anon, authenticated;
grant execute on function public.hapus_produk_permanen(uuid, uuid) to service_role;

-- 14. Toko (versi final)
-- Fungsi transaksi untuk menghapus seluruh data toko secara aman sebelum menghapus akun auth.users.
-- Menolak jika masih ada pesanan aktif atau refund tertunda.

create or replace function public.hapus_toko_permanen(p_toko_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_pemilik uuid;
  v_pesanan uuid;
  v_pesanan_aktif integer := 0;
  v_refund_tertunda integer := 0;
begin
  select pemilik_id into v_pemilik
  from public.toko
  where id = p_toko_id
  for update;

  if v_pemilik is null then
    raise exception 'tidak_ditemukan' using errcode = 'P0002';
  end if;

  select count(*) into v_pesanan_aktif
  from public.pesanan
  where toko_id = p_toko_id
    and status in ('menunggu', 'disetujui', 'diproses', 'siap_diambil', 'siap_dikirim');

  select count(*) into v_refund_tertunda
  from public.refund
  where toko_id = p_toko_id
    and status = 'menunggu_bukti';

  if v_pesanan_aktif > 0 or v_refund_tertunda > 0 then
    raise exception 'masih_ada_pesanan_aktif' using errcode = 'P0001';
  end if;

  -- 1. Tabel internal (private) yang merujuk ke toko/pesanan
  delete from private.riwayat_pesanan where toko_id = p_toko_id;
  delete from private.akses_dokumen where toko_id = p_toko_id;
  delete from private.pekerjaan where toko_id = p_toko_id;
  delete from private.operasi where toko_id = p_toko_id;
  delete from private.integrasi_instagram where toko_id = p_toko_id;

  -- 2. Tabel anak di schema public (urutan FK dari daun ke induk)
  delete from public.mutasi_penjualan where toko_id = p_toko_id;
  delete from public.refund where toko_id = p_toko_id;
  delete from public.kasus_pesanan where toko_id = p_toko_id;
  delete from public.notifikasi where toko_id = p_toko_id;
  delete from public.reservasi where toko_id = p_toko_id;
  delete from public.pembayaran where toko_id = p_toko_id;
  delete from public.revisi_pesanan where toko_id = p_toko_id;
  delete from public.bukti_bayar where toko_id = p_toko_id;
  delete from public.jejak_agen where toko_id = p_toko_id;
  -- Gunakan izin per pesanan dari jaga_item selama transaksi ini saja.
  for v_pesanan in select id from public.pesanan where toko_id = p_toko_id for update loop
    perform set_config('app.revisi_pesanan', v_pesanan::text, true);
    delete from public.pesanan_item where toko_id = p_toko_id and pesanan_id = v_pesanan;
  end loop;
  perform set_config('app.revisi_pesanan', '', true);

  -- 3. Tabel inti toko
  delete from public.pesanan where toko_id = p_toko_id;
  delete from public.pesan where pelanggan_id in (select id from public.pelanggan where toko_id = p_toko_id);
  delete from public.pelanggan where toko_id = p_toko_id;
  delete from public.produk where toko_id = p_toko_id;
  delete from public.pengetahuan where toko_id = p_toko_id;
  delete from public.tanggal_tutup where toko_id = p_toko_id;
  delete from public.pesan_pendamping where toko_id = p_toko_id;
  delete from public.langganan_notifikasi where toko_id = p_toko_id;

  -- 4. Baris toko induk
  delete from public.toko where id = p_toko_id;

  return jsonb_build_object('terhapus', true, 'toko_id', p_toko_id, 'pemilik_id', v_pemilik);
end;
$$;

revoke all on function public.hapus_toko_permanen(uuid) from public, anon, authenticated;
grant execute on function public.hapus_toko_permanen(uuid) to service_role;

-- Periksa metadata dan izin sebelum commit, tanpa memanggil kedua fungsi.
do $cek$
declare
  f regprocedure;
begin
  foreach f in array array[
    'public.hapus_produk_permanen(uuid,uuid)'::regprocedure,
    'public.hapus_toko_permanen(uuid)'::regprocedure
  ] loop
    if has_function_privilege('anon', f, 'EXECUTE')
       or has_function_privilege('authenticated', f, 'EXECUTE')
       or not has_function_privilege('service_role', f, 'EXECUTE') then
      raise exception 'Hak akses fungsi % tidak sesuai. Transaksi dibatalkan.', f;
    end if;
  end loop;
end;
$cek$;

notify pgrst, 'reload schema';
commit;

-- Ringkasan pemasangan. Nama fungsi di bawah adalah teks untuk pencarian metadata.
select
  'Migrasi 13-14 selesai' as hasil,
  to_regprocedure('public.hapus_produk_permanen(uuid,uuid)') is not null as fungsi_produk,
  to_regprocedure('public.hapus_toko_permanen(uuid)') is not null as fungsi_toko,
  exists (
    select 1 from pg_catalog.pg_proc
    where oid = to_regprocedure('public.hapus_toko_permanen(uuid)')
      and strpos(prosrc, 'menunggu_bukti') > 0
      and strpos(prosrc, 'app.revisi_pesanan') > 0
  ) as definisi_toko_v2;
