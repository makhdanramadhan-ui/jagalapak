-- Kuelola v2: perintah domain (RPC). Semua mutasi order, pembayaran, bukti,
-- reservasi, refund dan omzet melewati fungsi SECURITY DEFINER ini.
-- EXECUTE hanya untuk service_role; parameter toko/aktor/kunci tervalidasi server.
begin;

-- Kapasitas pre-order kini dihitung dari reservasi slot (ditahan + digunakan),
-- termasuk order yang sudah selesai; order kanal uji tidak membuat reservasi.
create or replace function private.cek_kapasitas(p_toko uuid, p_tanggal date, p_batas integer)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_batas is not null and (
    select count(*) from public.reservasi r
    where r.toko_id = p_toko and r.jenis = 'slot' and r.tanggal = p_tanggal
      and r.status in ('ditahan', 'digunakan')
  ) >= p_batas then
    raise exception 'tanggal_penuh';
  end if;
end;
$$;

-- 1. Operasi idempoten (private.operasi unik toko+aktor+aksi+kunci).
create or replace function private.klaim_operasi(
  p_toko_id uuid, p_aktor text, p_aksi text, p_kunci text, p_sidik text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_hasil jsonb;
  v_sidik text;
begin
  if p_kunci is null or p_kunci !~ '[^[:space:]]' then raise exception 'kunci_wajib'; end if;
  if p_aktor is null or p_aktor !~ '[^[:space:]]' then raise exception 'masukan_tidak_valid'; end if;
  select o.hasil_minimal, o.sidik_input into v_hasil, v_sidik
  from private.operasi o
  where o.toko_id = p_toko_id and o.aktor = p_aktor and o.aksi = p_aksi and o.kunci = p_kunci;
  if found then
    if v_sidik <> p_sidik then raise exception 'kunci_berbeda'; end if;
    return v_hasil;
  end if;
  return null;
end;
$$;

create or replace function private.simpan_operasi(
  p_toko_id uuid, p_aktor text, p_aksi text, p_kunci text, p_sidik text, p_hasil jsonb
) returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into private.operasi (toko_id, aktor, aksi, kunci, sidik_input, hasil_minimal)
  values (p_toko_id, p_aktor, p_aksi, p_kunci, p_sidik, p_hasil)
  on conflict (toko_id, aktor, aksi, kunci) do nothing;
end;
$$;

create or replace function private.catat_riwayat(
  p_toko_id uuid, p_pesanan_id uuid, p_versi integer, p_aksi text, p_pelaku text,
  p_status_awal text, p_status_akhir text, p_alasan text default null
) returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into private.riwayat_pesanan
    (toko_id, pesanan_id, versi, aksi, pelaku, status_awal, status_akhir, alasan)
  values (p_toko_id, p_pesanan_id, p_versi, p_aksi, p_pelaku, p_status_awal, p_status_akhir, p_alasan);
end;
$$;

create or replace function private.buat_notifikasi(
  p_toko_id uuid, p_kategori text, p_kunci text, p_pesanan_id uuid,
  p_pelanggan_id uuid, p_perlu_tindakan boolean default false
) returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifikasi
    (toko_id, kategori, kunci_peristiwa, pesanan_id, pelanggan_id, perlu_tindakan)
  values (p_toko_id, p_kategori, p_kunci, p_pesanan_id, p_pelanggan_id, p_perlu_tindakan)
  on conflict (toko_id, kunci_peristiwa) do nothing;
end;
$$;

-- 2. Produksi dimulai: reservasi ditahan menjadi digunakan dan stok fisik
--    dipotong sekali. Order kanal uji tidak memiliki reservasi sehingga aman.
create or replace function private.mulai_produksi(p_toko_id uuid, p_pesanan_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_stok integer;
begin
  for r in
    select id, jenis, produk_id, jumlah from public.reservasi
    where toko_id = p_toko_id and pesanan_id = p_pesanan_id and status = 'ditahan'
    order by id for update
  loop
    if r.jenis = 'stok' then
      select stok into v_stok from public.produk
      where toko_id = p_toko_id and id = r.produk_id for update;
      if not found or v_stok < r.jumlah then raise exception 'stok_kurang'; end if;
      update public.produk set stok = stok - r.jumlah
      where toko_id = p_toko_id and id = r.produk_id;
    end if;
    update public.reservasi set status = 'digunakan', diubah_pada = clock_timestamp()
    where id = r.id;
  end loop;
end;
$$;

-- 3. Inti persetujuan penjual (dipakai setujui_pesanan_v2 dan putuskan_pesanan_v2).
create or replace function private.setujui_inti(
  p_toko_id uuid, p_pesanan_id uuid, p_aktor text, p_versi integer
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  t public.toko;
  v_p public.pesanan;
  v_pel public.pelanggan;
  v_pelanggan_id uuid;
  v_item record;
  v_prod public.produk;
  v_ditahan integer;
  v_banyak bigint;
  v_total_item numeric;
  v_preorder boolean;
  v_uji boolean;
  v_metode text;
  v_durasi integer;
  v_status_bayar text;
  v_bayar_id uuid;
  v_now timestamp;
  v_hari_ini date;
  v_hari smallint;
  v_versi integer;
  v_p2 public.pesanan;
begin
  if p_versi is null or p_versi < 1 then raise exception 'versi_wajib'; end if;

  select * into t from public.toko where id = p_toko_id for update;
  if not found then raise exception 'tidak_ditemukan'; end if;

  select pelanggan_id into v_pelanggan_id from public.pesanan
  where id = p_pesanan_id and toko_id = p_toko_id;
  if not found then raise exception 'tidak_ditemukan'; end if;
  select * into v_pel from public.pelanggan
  where toko_id = p_toko_id and id = v_pelanggan_id for update;
  select * into v_p from public.pesanan
  where id = p_pesanan_id and toko_id = p_toko_id for update;

  if v_p.versi <> p_versi then raise exception 'versi_berubah'; end if;
  if v_p.status <> 'menunggu' then raise exception 'status_tidak_sesuai'; end if;
  if exists (select 1 from public.revisi_pesanan r
             where r.toko_id = p_toko_id and r.pesanan_id = p_pesanan_id and r.status = 'diusulkan') then
    raise exception 'revisi_tertunda';
  end if;

  v_now := statement_timestamp() at time zone 'Asia/Jakarta';
  v_hari_ini := v_now::date;
  if v_p.tanggal_ambil < v_hari_ini then raise exception 'tanggal_terlalu_dekat'; end if;
  if v_p.tanggal_ambil = v_hari_ini and v_p.jam_ambil is not null and v_p.jam_ambil <= v_now::time then
    raise exception 'jam_tidak_sah';
  end if;
  if exists (select 1 from public.tanggal_tutup tt
             where tt.toko_id = p_toko_id and tt.tanggal = v_p.tanggal_ambil) then
    raise exception 'tanggal_tutup';
  end if;
  if t.buka_pukul is not null then
    v_hari := extract(dow from v_p.tanggal_ambil)::smallint;
    if not (v_hari = any(t.hari_buka)) then raise exception 'tanggal_tutup'; end if;
    if v_p.jam_ambil is not null and (v_p.jam_ambil < t.buka_pukul or v_p.jam_ambil >= t.tutup_pukul) then
      raise exception 'jam_tidak_sah';
    end if;
  end if;

  select count(*), coalesce(sum(b.harga::bigint * i.jumlah), 0)
    into v_banyak, v_total_item
  from public.pesanan_item i
  join public.produk b on b.toko_id = p_toko_id and b.id = i.produk_id
  where i.pesanan_id = p_pesanan_id;
  if v_banyak = 0 then raise exception 'masukan_tidak_valid'; end if;
  if v_total_item + v_p.ongkir <> v_p.total then raise exception 'harga_berubah'; end if;
  v_preorder := exists (
    select 1 from public.pesanan_item i
    where i.pesanan_id = p_pesanan_id and i.cara_jual = 'preorder'
  );

  if v_preorder then
    perform private.cek_kapasitas(p_toko_id, v_p.tanggal_ambil, t.kapasitas_harian);
  end if;

  v_uji := v_pel.kanal = 'uji';

  for v_item in
    select i.produk_id, min(i.cara_jual) as cara_jual, sum(i.jumlah)::integer as qty
    from public.pesanan_item i
    where i.pesanan_id = p_pesanan_id
    group by i.produk_id order by i.produk_id
  loop
    select * into v_prod from public.produk
    where toko_id = p_toko_id and id = v_item.produk_id for update;
    if not found or not v_prod.aktif then raise exception 'tidak_ditemukan'; end if;
    if v_item.cara_jual = 'siap' then
      select coalesce(sum(r.jumlah), 0) into v_ditahan
      from public.reservasi r
      where r.toko_id = p_toko_id and r.produk_id = v_item.produk_id
        and r.jenis = 'stok' and r.status = 'ditahan';
      if v_prod.stok - v_ditahan < v_item.qty then raise exception 'stok_kurang'; end if;
    end if;
  end loop;

  v_metode := coalesce(t.cara_bayar, 'saat_ambil');
  v_durasi := case when v_uji then 120 else 10800 end;
  v_status_bayar := case when v_metode = 'saat_ambil' then 'saat_serah' else 'belum_ditagih' end;

  insert into public.pembayaran
    (toko_id, pesanan_id, metode, status, nominal, tujuan_snapshot, durasi_detik)
  values (
    p_toko_id, p_pesanan_id, v_metode, v_status_bayar, v_p.total,
    case when v_metode = 'di_muka' then jsonb_build_object(
      'qris_url', t.qris_url, 'rekening', t.rekening, 'nama_penerima', t.nama_penerima)
    else '{}'::jsonb end,
    v_durasi
  )
  returning id into v_bayar_id;

  if not v_uji then
    for v_item in
      select i.produk_id, sum(i.jumlah)::integer as qty
      from public.pesanan_item i
      where i.pesanan_id = p_pesanan_id and i.cara_jual = 'siap'
      group by i.produk_id order by i.produk_id
    loop
      insert into public.reservasi (toko_id, pesanan_id, jenis, produk_id, jumlah, status)
      values (p_toko_id, p_pesanan_id, 'stok', v_item.produk_id, v_item.qty, 'ditahan');
    end loop;
    if v_preorder then
      insert into public.reservasi (toko_id, pesanan_id, jenis, tanggal, jumlah, status)
      values (p_toko_id, p_pesanan_id, 'slot', v_p.tanggal_ambil, 1, 'ditahan');
    end if;
  end if;

  update public.pesanan set status = 'disetujui', versi = v_p.versi + 1
  where id = p_pesanan_id and toko_id = p_toko_id
  returning * into v_p2;
  v_versi := v_p2.versi;

  if v_metode = 'saat_ambil' then
    perform private.mulai_produksi(p_toko_id, p_pesanan_id);
    update public.pesanan set status = 'diproses', versi = v_versi
    where id = p_pesanan_id and toko_id = p_toko_id
    returning * into v_p2;
  else
    insert into private.pekerjaan (toko_id, jenis, kunci_unik, referensi)
    values (p_toko_id, 'kirim_instruksi', 'instruksi:' || p_pesanan_id,
      jsonb_build_object('pesanan_id', p_pesanan_id, 'pembayaran_id', v_bayar_id,
        'versi', v_versi, 'metode', v_metode))
    on conflict (toko_id, jenis, kunci_unik) do nothing;
  end if;

  perform private.catat_riwayat(p_toko_id, p_pesanan_id, v_versi, 'setujui', p_aktor,
    'menunggu', v_p2.status, null);
  perform private.buat_notifikasi(p_toko_id, 'pesanan', 'pesanan_disetujui:' || p_pesanan_id,
    p_pesanan_id, v_pelanggan_id, false);

  return jsonb_build_object(
    'id', p_pesanan_id, 'kode', v_p2.kode, 'versi', v_versi, 'status', v_p2.status,
    'pembayaran', jsonb_build_object(
      'id', v_bayar_id, 'metode', v_metode, 'status', v_status_bayar,
      'nominal', v_p2.total, 'durasi_detik', v_durasi));
end;
$$;

-- 4. RPC publik.
create or replace function public.simpan_draf_v2(
  p_toko_id uuid, p_pelanggan_id uuid, p_aktor text, p_kunci text,
  p_tanggal_ambil date, p_jam_ambil time, p_cara_terima text, p_alamat_antar text,
  p_catatan text, p_item jsonb, p_ongkir integer default 0, p_versi integer default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_sidik text;
  v_ada jsonb;
  v_draf public.pesanan;
  v_banyak bigint;
  v_total numeric;
  v_ongkir integer;
  v_alamat text;
  v_versi integer;
  v_hasil jsonb;
begin
  perform 1 from public.toko where id = p_toko_id for update;
  if not found then raise exception 'tidak_ditemukan'; end if;
  perform 1 from public.pelanggan where toko_id = p_toko_id and id = p_pelanggan_id for update;
  if not found then raise exception 'tidak_ditemukan'; end if;

  if p_cara_terima not in ('ambil', 'antar') then raise exception 'masukan_tidak_valid'; end if;
  if p_tanggal_ambil is null then raise exception 'masukan_tidak_valid'; end if;
  if p_item is null or jsonb_typeof(p_item) <> 'array' or jsonb_array_length(p_item) = 0 then
    raise exception 'masukan_tidak_valid';
  end if;
  if p_cara_terima = 'antar' then
    if coalesce(p_alamat_antar, '') !~ '[^[:space:]]' then raise exception 'masukan_tidak_valid'; end if;
    v_ongkir := coalesce(p_ongkir, 0);
    if v_ongkir < 0 then raise exception 'masukan_tidak_valid'; end if;
    v_alamat := btrim(p_alamat_antar);
  else
    if coalesce(p_ongkir, 0) <> 0 then raise exception 'masukan_tidak_valid'; end if;
    v_ongkir := 0;
    v_alamat := null;
  end if;

  v_sidik := md5(jsonb_build_object(
    'toko', p_toko_id, 'pelanggan', p_pelanggan_id, 'tanggal', p_tanggal_ambil,
    'jam', p_jam_ambil, 'cara', p_cara_terima, 'alamat', v_alamat, 'catatan', p_catatan,
    'item', p_item, 'ongkir', v_ongkir, 'versi', p_versi)::text);
  v_ada := private.klaim_operasi(p_toko_id, p_aktor, 'simpan_draf', p_kunci, v_sidik);
  if v_ada is not null then return v_ada; end if;

  if exists (
    select 1 from jsonb_to_recordset(p_item) as i(produk_id uuid)
    join public.produk b on b.toko_id = p_toko_id and b.id = i.produk_id
    where not b.aktif
  ) or exists (
    select 1 from jsonb_to_recordset(p_item) as i(produk_id uuid)
    where not exists (select 1 from public.produk b
                      where b.toko_id = p_toko_id and b.id = i.produk_id)
  ) then
    raise exception 'tidak_ditemukan';
  end if;

  select count(*), coalesce(sum(b.harga::bigint * i.jumlah), 0)
    into v_banyak, v_total
  from jsonb_to_recordset(p_item) as i(produk_id uuid, jumlah integer, detail jsonb)
  join public.produk b on b.id = i.produk_id and b.toko_id = p_toko_id and b.aktif
  where i.jumlah between 1 and 1000;
  if v_banyak <> jsonb_array_length(p_item) then raise exception 'masukan_tidak_valid'; end if;
  if v_total + v_ongkir < 1 or v_total + v_ongkir > 2147483647 then
    raise exception 'masukan_tidak_valid';
  end if;

  select * into v_draf from public.pesanan
  where toko_id = p_toko_id and pelanggan_id = p_pelanggan_id and status = 'draf' for update;

  if found then
    if p_versi is null or p_versi < 1 then raise exception 'versi_wajib'; end if;
    if v_draf.versi <> p_versi then raise exception 'versi_berubah'; end if;
    update public.pesanan set
      tanggal_ambil = p_tanggal_ambil, jam_ambil = p_jam_ambil,
      cara_terima = p_cara_terima, alamat_antar = v_alamat, catatan = p_catatan,
      ongkir = v_ongkir, total = (v_total + v_ongkir)::integer, versi = v_draf.versi + 1
    where id = v_draf.id and toko_id = p_toko_id
    returning * into v_draf;
    delete from public.pesanan_item where pesanan_id = v_draf.id and toko_id = p_toko_id;
    v_versi := v_draf.versi;
    perform private.catat_riwayat(p_toko_id, v_draf.id, v_versi, 'simpan_draf', p_aktor,
      'draf', 'draf', null);
  else
    insert into public.pesanan
      (toko_id, pelanggan_id, tanggal_ambil, jam_ambil, cara_terima, alamat_antar,
       catatan, ongkir, total)
    values (p_toko_id, p_pelanggan_id, p_tanggal_ambil, p_jam_ambil, p_cara_terima,
      v_alamat, p_catatan, v_ongkir, (v_total + v_ongkir)::integer)
    returning * into v_draf;
    v_versi := v_draf.versi;
  end if;

  insert into public.pesanan_item (pesanan_id, produk_id, jumlah, detail)
  select v_draf.id, i.produk_id, i.jumlah, coalesce(i.detail, '{}'::jsonb)
  from jsonb_to_recordset(p_item) as i(produk_id uuid, jumlah integer, detail jsonb)
  order by i.produk_id;

  v_hasil := jsonb_build_object(
    'id', v_draf.id, 'kode', v_draf.kode, 'versi', v_versi, 'status', 'draf',
    'total', v_draf.total);
  perform private.simpan_operasi(p_toko_id, p_aktor, 'simpan_draf', p_kunci, v_sidik, v_hasil);
  return v_hasil;
end;
$$;

create or replace function public.ajukan_pesanan_v2(
  p_toko_id uuid, p_pesanan_id uuid, p_aktor text, p_kunci text, p_versi integer
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_sidik text;
  v_ada jsonb;
  v_pelanggan_id uuid;
  v_p public.pesanan;
  v_versi integer;
  v_hasil jsonb;
begin
  if p_versi is null or p_versi < 1 then raise exception 'versi_wajib'; end if;
  perform 1 from public.toko where id = p_toko_id for update;
  if not found then raise exception 'tidak_ditemukan'; end if;
  select pelanggan_id into v_pelanggan_id from public.pesanan
  where id = p_pesanan_id and toko_id = p_toko_id;
  if not found then raise exception 'tidak_ditemukan'; end if;
  perform 1 from public.pelanggan where toko_id = p_toko_id and id = v_pelanggan_id for update;
  select * into v_p from public.pesanan where id = p_pesanan_id and toko_id = p_toko_id for update;

  v_sidik := md5(jsonb_build_object('toko', p_toko_id, 'pesanan', p_pesanan_id,
    'versi', p_versi)::text);
  v_ada := private.klaim_operasi(p_toko_id, p_aktor, 'ajukan_pesanan', p_kunci, v_sidik);
  if v_ada is not null then return v_ada; end if;

  if v_p.versi <> p_versi then raise exception 'versi_berubah'; end if;
  if v_p.status <> 'draf' then raise exception 'status_tidak_sesuai'; end if;
  if not exists (select 1 from public.pesanan_item i where i.pesanan_id = p_pesanan_id) then
    raise exception 'masukan_tidak_valid';
  end if;

  update public.pesanan set status = 'menunggu', diajukan_pada = clock_timestamp(),
    versi = v_p.versi + 1
  where id = p_pesanan_id and toko_id = p_toko_id
  returning * into v_p;
  v_versi := v_p.versi;

  perform private.catat_riwayat(p_toko_id, p_pesanan_id, v_versi, 'ajukan', p_aktor,
    'draf', 'menunggu', null);
  perform private.buat_notifikasi(p_toko_id, 'pesanan', 'pesanan_diajukan:' || p_pesanan_id,
    p_pesanan_id, v_pelanggan_id, true);

  v_hasil := jsonb_build_object('id', p_pesanan_id, 'kode', v_p.kode, 'versi', v_versi,
    'status', 'menunggu');
  perform private.simpan_operasi(p_toko_id, p_aktor, 'ajukan_pesanan', p_kunci, v_sidik, v_hasil);
  return v_hasil;
end;
$$;

create or replace function public.revisi_pesanan_v2(
  p_toko_id uuid, p_pesanan_id uuid, p_aktor text, p_kunci text, p_versi integer,
  p_aksi text, p_item jsonb default null, p_revisi_id uuid default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_sidik text;
  v_ada jsonb;
  v_pelanggan_id uuid;
  v_p public.pesanan;
  v_rev public.revisi_pesanan;
  v_banyak bigint;
  v_total numeric;
  v_versi integer;
  v_hasil jsonb;
  v_norm jsonb;
begin
  if p_versi is null or p_versi < 1 then raise exception 'versi_wajib'; end if;
  if p_aksi not in ('usul', 'terapkan', 'buang') then raise exception 'masukan_tidak_valid'; end if;
  perform 1 from public.toko where id = p_toko_id for update;
  if not found then raise exception 'tidak_ditemukan'; end if;
  select pelanggan_id into v_pelanggan_id from public.pesanan
  where id = p_pesanan_id and toko_id = p_toko_id;
  if not found then raise exception 'tidak_ditemukan'; end if;
  perform 1 from public.pelanggan where toko_id = p_toko_id and id = v_pelanggan_id for update;
  select * into v_p from public.pesanan where id = p_pesanan_id and toko_id = p_toko_id for update;

  v_sidik := md5(jsonb_build_object('toko', p_toko_id, 'pesanan', p_pesanan_id,
    'versi', p_versi, 'aksi', p_aksi, 'item', p_item, 'revisi', p_revisi_id)::text);
  v_ada := private.klaim_operasi(p_toko_id, p_aktor, 'revisi_pesanan', p_kunci, v_sidik);
  if v_ada is not null then return v_ada; end if;

  if v_p.versi <> p_versi then raise exception 'versi_berubah'; end if;
  if v_p.status <> 'menunggu' then raise exception 'status_tidak_sesuai'; end if;

  if p_aksi = 'usul' then
    if exists (select 1 from public.revisi_pesanan r
               where r.toko_id = p_toko_id and r.pesanan_id = p_pesanan_id
                 and r.status = 'diusulkan') then
      raise exception 'revisi_tertunda';
    end if;
    if p_item is null or jsonb_typeof(p_item) <> 'array' or jsonb_array_length(p_item) = 0 then
      raise exception 'masukan_tidak_valid';
    end if;
    select count(*), coalesce(sum(b.harga::bigint * i.jumlah), 0)
      into v_banyak, v_total
    from jsonb_to_recordset(p_item) as i(produk_id uuid, jumlah integer, detail jsonb)
    join public.produk b on b.id = i.produk_id and b.toko_id = p_toko_id and b.aktif
    where i.jumlah between 1 and 1000;
    if v_banyak <> jsonb_array_length(p_item) then raise exception 'masukan_tidak_valid'; end if;
    if v_total + v_p.ongkir < 1 or v_total + v_p.ongkir > 2147483647 then
      raise exception 'masukan_tidak_valid';
    end if;
    select coalesce(jsonb_agg(jsonb_build_object(
      'produk_id', i.produk_id, 'jumlah', i.jumlah, 'detail', coalesce(i.detail, '{}'::jsonb),
      'nama_produk', b.nama, 'harga_satuan', b.harga, 'cara_jual', b.cara_jual)), '[]'::jsonb)
      into v_norm
    from jsonb_to_recordset(p_item) as i(produk_id uuid, jumlah integer, detail jsonb)
    join public.produk b on b.id = i.produk_id and b.toko_id = p_toko_id and b.aktif;
    insert into public.revisi_pesanan (toko_id, pesanan_id, versi_dasar, rincian)
    values (p_toko_id, p_pesanan_id, p_versi + 1,
      jsonb_build_object('item', v_norm, 'total', (v_total + v_p.ongkir)::integer,
        'ongkir', v_p.ongkir))
    returning * into v_rev;
    update public.pesanan set versi = v_p.versi + 1
    where id = p_pesanan_id and toko_id = p_toko_id;
    v_versi := p_versi + 1;
    perform private.catat_riwayat(p_toko_id, p_pesanan_id, v_versi, 'usul_revisi', p_aktor,
      'menunggu', 'menunggu', null);
    perform private.buat_notifikasi(p_toko_id, 'pesanan', 'revisi_diusulkan:' || v_rev.id,
      p_pesanan_id, v_pelanggan_id, true);
    v_hasil := jsonb_build_object('revisi_id', v_rev.id, 'versi', v_versi,
      'total', (v_total + v_p.ongkir)::integer, 'status', 'diusulkan');
  else
    if p_revisi_id is null then raise exception 'masukan_tidak_valid'; end if;
    select * into v_rev from public.revisi_pesanan
    where toko_id = p_toko_id and pesanan_id = p_pesanan_id and id = p_revisi_id for update;
    if not found then raise exception 'tidak_ditemukan'; end if;
    if v_rev.status <> 'diusulkan' or v_rev.versi_dasar <> p_versi then
      raise exception 'versi_berubah';
    end if;
    if p_aksi = 'terapkan' then
      perform set_config('app.revisi_pesanan', p_pesanan_id::text, true);
      delete from public.pesanan_item where pesanan_id = p_pesanan_id and toko_id = p_toko_id;
      insert into public.pesanan_item (pesanan_id, produk_id, jumlah, detail)
      select p_pesanan_id, (e ->> 'produk_id')::uuid, (e ->> 'jumlah')::integer,
        coalesce(e -> 'detail', '{}'::jsonb)
      from jsonb_array_elements(v_rev.rincian -> 'item') e;
      perform set_config('app.revisi_pesanan', '', true);
      select coalesce(sum(i.harga_satuan::bigint * i.jumlah), 0) into v_total
      from public.pesanan_item i where i.pesanan_id = p_pesanan_id;
      update public.pesanan set total = (v_total + v_p.ongkir)::integer, versi = v_p.versi + 1
      where id = p_pesanan_id and toko_id = p_toko_id
      returning * into v_p;
      update public.revisi_pesanan set status = 'diterapkan', dikonfirmasi_pada = clock_timestamp()
      where id = p_revisi_id and toko_id = p_toko_id;
      v_versi := v_p.versi;
      perform private.catat_riwayat(p_toko_id, p_pesanan_id, v_versi, 'revisi_diterapkan', p_aktor,
        'menunggu', 'menunggu', null);
      v_hasil := jsonb_build_object('revisi_id', p_revisi_id, 'versi', v_versi,
        'total', v_p.total, 'status', 'diterapkan');
    else
      update public.revisi_pesanan set status = 'gugur'
      where id = p_revisi_id and toko_id = p_toko_id;
      v_versi := p_versi;
      v_hasil := jsonb_build_object('revisi_id', p_revisi_id, 'versi', v_versi,
        'status', 'gugur');
    end if;
  end if;

  perform private.simpan_operasi(p_toko_id, p_aktor, 'revisi_pesanan', p_kunci, v_sidik, v_hasil);
  return v_hasil;
end;
$$;

create or replace function public.setujui_pesanan_v2(
  p_toko_id uuid, p_pesanan_id uuid, p_aktor text, p_kunci text, p_versi integer
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_sidik text;
  v_ada jsonb;
  v_hasil jsonb;
begin
  perform 1 from public.toko where id = p_toko_id for update;
  if not found then raise exception 'tidak_ditemukan'; end if;
  v_sidik := md5(jsonb_build_object('toko', p_toko_id, 'pesanan', p_pesanan_id,
    'versi', p_versi)::text);
  v_ada := private.klaim_operasi(p_toko_id, p_aktor, 'setujui_pesanan', p_kunci, v_sidik);
  if v_ada is not null then return v_ada; end if;
  v_hasil := private.setujui_inti(p_toko_id, p_pesanan_id, p_aktor, p_versi);
  perform private.simpan_operasi(p_toko_id, p_aktor, 'setujui_pesanan', p_kunci, v_sidik, v_hasil);
  return v_hasil;
end;
$$;

create or replace function public.catat_instruksi_v2(
  p_toko_id uuid, p_pembayaran_id uuid, p_aktor text, p_kunci text, p_berhasil boolean,
  p_terkirim_pada timestamptz default null, p_id_eksternal text default null,
  p_galat text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_sidik text;
  v_ada jsonb;
  v_b public.pembayaran;
  v_pesanan_id uuid;
  v_pelanggan_id uuid;
  v_p public.pesanan;
  v_kirim timestamptz;
  v_versi integer;
  v_hasil jsonb;
begin
  perform 1 from public.toko where id = p_toko_id for update;
  if not found then raise exception 'tidak_ditemukan'; end if;
  select pesanan_id into v_pesanan_id from public.pembayaran
  where id = p_pembayaran_id and toko_id = p_toko_id;
  if not found then raise exception 'tidak_ditemukan'; end if;
  select pelanggan_id into v_pelanggan_id from public.pesanan
  where id = v_pesanan_id and toko_id = p_toko_id;
  perform 1 from public.pelanggan where toko_id = p_toko_id and id = v_pelanggan_id for update;
  select * into v_p from public.pesanan where id = v_pesanan_id and toko_id = p_toko_id for update;
  select * into v_b from public.pembayaran
  where id = p_pembayaran_id and toko_id = p_toko_id for update;

  v_sidik := md5(jsonb_build_object('toko', p_toko_id, 'pembayaran', p_pembayaran_id,
    'berhasil', p_berhasil, 'terkirim', p_terkirim_pada, 'eksternal', p_id_eksternal,
    'galat', p_galat)::text);
  v_ada := private.klaim_operasi(p_toko_id, p_aktor, 'catat_instruksi', p_kunci, v_sidik);
  if v_ada is not null then return v_ada; end if;

  if v_b.status = 'saat_serah' then raise exception 'status_tidak_sesuai'; end if;

  if v_b.instruksi_terkirim_pada is not null then
    -- Kirim ulang tidak pernah menggeser waktu kirim pertama maupun tenggat.
    v_hasil := jsonb_build_object('pembayaran_id', v_b.id, 'status', v_b.status,
      'instruksi_terkirim_pada', v_b.instruksi_terkirim_pada,
      'kedaluwarsa_pada', v_b.kedaluwarsa_pada, 'pesanan_versi', v_p.versi, 'berubah', false);
    perform private.simpan_operasi(p_toko_id, p_aktor, 'catat_instruksi', p_kunci, v_sidik, v_hasil);
    return v_hasil;
  end if;

  if p_berhasil then
    if v_b.status <> 'belum_ditagih' then raise exception 'status_tidak_sesuai'; end if;
    if v_p.status <> 'disetujui' then raise exception 'status_tidak_sesuai'; end if;
    v_kirim := coalesce(p_terkirim_pada, clock_timestamp());
    update public.pembayaran set
      status = 'menunggu_bayar',
      instruksi_terkirim_pada = v_kirim,
      kedaluwarsa_pada = v_kirim + v_b.durasi_detik * interval '1 second',
      diperbarui_pada = clock_timestamp()
    where id = v_b.id and toko_id = p_toko_id
    returning * into v_b;
    update public.pesanan set versi = v_p.versi + 1
    where id = v_p.id and toko_id = p_toko_id returning * into v_p;
    v_versi := v_p.versi;
    update private.pekerjaan set status = 'berhasil', coba = coba + 1,
      id_eksternal = p_id_eksternal, galat = null, diperbarui_pada = clock_timestamp()
    where toko_id = p_toko_id and jenis = 'kirim_instruksi' and kunci_unik = 'instruksi:' || v_p.id;
    perform private.catat_riwayat(p_toko_id, v_p.id, v_versi, 'instruksi_terkirim', p_aktor,
      v_p.status, v_p.status, null);
  else
    update private.pekerjaan set coba = coba + 1, galat = p_galat,
      status = case when p_galat is null then 'siap' else 'perlu_cek' end,
      tersedia_pada = clock_timestamp() + interval '1 minute',
      diperbarui_pada = clock_timestamp()
    where toko_id = p_toko_id and jenis = 'kirim_instruksi' and kunci_unik = 'instruksi:' || v_p.id;
    v_versi := v_p.versi;
  end if;

  v_hasil := jsonb_build_object('pembayaran_id', v_b.id, 'status', v_b.status,
    'instruksi_terkirim_pada', v_b.instruksi_terkirim_pada,
    'kedaluwarsa_pada', v_b.kedaluwarsa_pada, 'pesanan_versi', v_versi,
    'berubah', v_b.instruksi_terkirim_pada is not null);
  perform private.simpan_operasi(p_toko_id, p_aktor, 'catat_instruksi', p_kunci, v_sidik, v_hasil);
  return v_hasil;
end;
$$;

create or replace function public.terima_bukti_v2(
  p_toko_id uuid, p_pesanan_id uuid, p_aktor text, p_kunci text, p_versi integer,
  p_sidik text, p_foto text default null, p_pesan_id uuid default null,
  p_nomor_referensi text default null, p_dikirim_pada timestamptz default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_sidik_op text;
  v_ada jsonb;
  v_pelanggan_id uuid;
  v_p public.pesanan;
  v_b public.pembayaran;
  v_lama public.bukti_bayar;
  v_bukti public.bukti_bayar;
  v_kirim timestamptz;
  v_tepat boolean;
  v_coba smallint;
  v_versi integer;
  v_hasil jsonb;
begin
  if p_versi is null or p_versi < 1 then raise exception 'versi_wajib'; end if;
  if p_sidik is null or length(p_sidik) <> 64 then raise exception 'masukan_tidak_valid'; end if;
  perform 1 from public.toko where id = p_toko_id for update;
  if not found then raise exception 'tidak_ditemukan'; end if;
  select pelanggan_id into v_pelanggan_id from public.pesanan
  where id = p_pesanan_id and toko_id = p_toko_id;
  if not found then raise exception 'tidak_ditemukan'; end if;
  perform 1 from public.pelanggan where toko_id = p_toko_id and id = v_pelanggan_id for update;
  select * into v_p from public.pesanan where id = p_pesanan_id and toko_id = p_toko_id for update;
  select * into v_b from public.pembayaran where toko_id = p_toko_id and pesanan_id = p_pesanan_id
  for update;
  if not found then raise exception 'tidak_ditemukan'; end if;

  v_sidik_op := md5(jsonb_build_object('toko', p_toko_id, 'pesanan', p_pesanan_id,
    'versi', p_versi, 'sidik', p_sidik, 'foto', p_foto, 'pesan', p_pesan_id,
    'ref', p_nomor_referensi, 'kirim', p_dikirim_pada)::text);
  v_ada := private.klaim_operasi(p_toko_id, p_aktor, 'terima_bukti', p_kunci, v_sidik_op);
  if v_ada is not null then return v_ada; end if;

  if v_p.versi <> p_versi then raise exception 'versi_berubah'; end if;
  if v_p.status <> 'disetujui' then raise exception 'status_tidak_sesuai'; end if;
  if v_b.status not in ('menunggu_bayar', 'memeriksa', 'perlu_cek') then
    raise exception 'status_tidak_sesuai';
  end if;
  if v_b.instruksi_terkirim_pada is null then raise exception 'status_tidak_sesuai'; end if;

  if p_pesan_id is not null then
    select * into v_lama from public.bukti_bayar
    where toko_id = p_toko_id and pesan_id = p_pesan_id;
    if found then
      v_hasil := jsonb_build_object('bukti_id', v_lama.id, 'pesanan_id', p_pesanan_id,
        'status', v_lama.status, 'percobaan', v_lama.nomor_percobaan,
        'tepat_waktu', v_lama.tepat_waktu, 'versi', v_p.versi, 'duplikat', true);
      perform private.simpan_operasi(p_toko_id, p_aktor, 'terima_bukti', p_kunci, v_sidik_op, v_hasil);
      return v_hasil;
    end if;
  end if;

  if exists (select 1 from public.bukti_bayar b
             where b.toko_id = p_toko_id and b.status = 'cocok'
               and (b.sidik = p_sidik or (p_nomor_referensi is not null
                 and b.nomor_referensi = p_nomor_referensi))) then
    raise exception 'bukti_sudah_dipakai';
  end if;

  select (count(*) + 1)::smallint into v_coba from public.bukti_bayar
  where toko_id = p_toko_id and pesanan_id = p_pesanan_id and nomor_percobaan is not null;
  if v_coba > 5 then raise exception 'status_tidak_sesuai'; end if;

  v_kirim := coalesce(p_dikirim_pada, clock_timestamp());
  v_tepat := v_kirim <= v_b.kedaluwarsa_pada;

  insert into public.bukti_bayar
    (toko_id, pelanggan_id, pesanan_id, status, foto, sidik, nomor_referensi, pesan_id,
     dikirim_pada, diterima_pada, tepat_waktu, nomor_percobaan)
  values (p_toko_id, v_pelanggan_id, p_pesanan_id, 'belum_dicek', p_foto, p_sidik,
    p_nomor_referensi, p_pesan_id, v_kirim, clock_timestamp(), v_tepat, v_coba)
  returning * into v_bukti;

  if v_tepat then
    update public.pembayaran set status = 'memeriksa', diperbarui_pada = clock_timestamp()
    where id = v_b.id and toko_id = p_toko_id
      and status in ('menunggu_bayar', 'memeriksa', 'perlu_cek');
  else
    update public.pembayaran set status = 'perlu_cek', diperbarui_pada = clock_timestamp()
    where id = v_b.id and toko_id = p_toko_id and status <> 'perlu_cek';
    insert into public.kasus_pesanan (toko_id, pesanan_id, jenis, alasan)
    values (p_toko_id, p_pesanan_id, 'bukti_telat', 'bukti_diterima_setelah_tenggat')
    on conflict (toko_id, pesanan_id, jenis) where status = 'terbuka' do nothing;
  end if;

  update public.pesanan set versi = v_p.versi + 1
  where id = p_pesanan_id and toko_id = p_toko_id returning * into v_p;
  v_versi := v_p.versi;
  perform private.catat_riwayat(p_toko_id, p_pesanan_id, v_versi, 'bukti_diterima', p_aktor,
    'disetujui', 'disetujui', null);
  perform private.buat_notifikasi(p_toko_id, 'pembayaran', 'bukti_diterima:' || v_bukti.id,
    p_pesanan_id, v_pelanggan_id, false);

  v_hasil := jsonb_build_object('bukti_id', v_bukti.id, 'pesanan_id', p_pesanan_id,
    'status', 'belum_dicek', 'percobaan', v_coba, 'tepat_waktu', v_tepat,
    'versi', v_versi, 'duplikat', false);
  perform private.simpan_operasi(p_toko_id, p_aktor, 'terima_bukti', p_kunci, v_sidik_op, v_hasil);
  return v_hasil;
end;
$$;

create or replace function public.nilai_bukti_v2(
  p_toko_id uuid, p_bukti_id uuid, p_aktor text, p_kunci text, p_versi integer,
  p_keputusan text, p_temuan text[] default '{}'
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_sidik text;
  v_ada jsonb;
  v_bukti public.bukti_bayar;
  v_pesanan_id uuid;
  v_pelanggan_id uuid;
  v_p public.pesanan;
  v_b public.pembayaran;
  v_pel public.pelanggan;
  v_terblokir boolean;
  v_bisa_pulih boolean;
  v_versi integer;
  v_status_bayar text;
  v_status_pesanan text;
  v_gagal integer;
  v_hasil jsonb;
  v_produk record;
  v_stok integer;
  v_terpakai integer;
  v_awal text;
  v_dipulihkan boolean := false;
begin
  if p_versi is null or p_versi < 1 then raise exception 'versi_wajib'; end if;
  if p_keputusan not in ('cocok', 'tidak_cocok') then raise exception 'masukan_tidak_valid'; end if;
  perform 1 from public.toko where id = p_toko_id for update;
  if not found then raise exception 'tidak_ditemukan'; end if;
  select pesanan_id into v_pesanan_id from public.bukti_bayar
  where id = p_bukti_id and toko_id = p_toko_id;
  if not found then raise exception 'tidak_ditemukan'; end if;
  select pelanggan_id into v_pelanggan_id from public.pesanan
  where id = v_pesanan_id and toko_id = p_toko_id;
  perform 1 from public.pelanggan where toko_id = p_toko_id and id = v_pelanggan_id for update;
  select * into v_p from public.pesanan where id = v_pesanan_id and toko_id = p_toko_id for update;
  select * into v_b from public.pembayaran where toko_id = p_toko_id and pesanan_id = v_pesanan_id
  for update;
  if not found then raise exception 'tidak_ditemukan'; end if;
  select * into v_bukti from public.bukti_bayar
  where id = p_bukti_id and toko_id = p_toko_id for update;
  select * into v_pel from public.pelanggan where toko_id = p_toko_id and id = v_pelanggan_id;

  v_sidik := md5(jsonb_build_object('toko', p_toko_id, 'bukti', p_bukti_id,
    'versi', p_versi, 'keputusan', p_keputusan, 'temuan', p_temuan)::text);
  v_ada := private.klaim_operasi(p_toko_id, p_aktor, 'nilai_bukti', p_kunci, v_sidik);
  if v_ada is not null then return v_ada; end if;

  if v_bukti.status <> 'belum_dicek' then raise exception 'status_tidak_sesuai'; end if;
  if v_p.versi <> p_versi then raise exception 'versi_berubah'; end if;

  if p_keputusan = 'cocok' then
    if v_b.status not in ('memeriksa', 'perlu_cek') then raise exception 'status_tidak_sesuai'; end if;
  else
    if v_b.status not in ('memeriksa', 'menunggu_bayar', 'perlu_cek') then
      raise exception 'status_tidak_sesuai';
    end if;
  end if;

  v_awal := v_p.status;
  update public.bukti_bayar set status = p_keputusan, dinilai_pada = clock_timestamp(),
    temuan = coalesce(p_temuan, '{}')
  where id = p_bukti_id and toko_id = p_toko_id;

  if p_keputusan = 'cocok' then
    v_terblokir := exists (
      select 1 from public.kasus_pesanan k
      where k.toko_id = p_toko_id and k.pesanan_id = v_pesanan_id
        and k.status = 'terbuka' and k.jenis in ('pembatalan', 'sengketa_dana')
    );

    if v_p.status = 'dibatalkan' then
      -- Pemulihan hanya untuk pembatalan otomatis karena waktu habis.
      if v_p.alasan_batal is distinct from 'waktu_habis' or v_bukti.tepat_waktu is not true
         or v_terblokir then
        raise exception 'status_tidak_sesuai';
      end if;
      v_bisa_pulih := true;
      for v_produk in
        select r.produk_id, r.jumlah from public.reservasi r
        where r.toko_id = p_toko_id and r.pesanan_id = v_pesanan_id
          and r.jenis = 'stok' and r.status = 'dilepas'
        order by r.produk_id for update
      loop
        select stok into v_stok from public.produk
        where toko_id = p_toko_id and id = v_produk.produk_id for update;
        select coalesce(sum(r2.jumlah), 0) into v_terpakai from public.reservasi r2
        where r2.toko_id = p_toko_id and r2.produk_id = v_produk.produk_id
          and r2.jenis = 'stok' and r2.status = 'ditahan';
        if v_stok - v_terpakai < v_produk.jumlah then v_bisa_pulih := false; end if;
      end loop;
      if v_bisa_pulih then
        select t.kapasitas_harian into v_terpakai from public.toko t where t.id = p_toko_id;
        if v_terpakai is not null and (
          select count(*) from public.reservasi r where r.toko_id = p_toko_id
            and r.jenis = 'slot' and r.tanggal = v_p.tanggal_ambil
            and r.status in ('ditahan', 'digunakan') and r.pesanan_id <> v_pesanan_id
        ) >= v_terpakai then
          v_bisa_pulih := false;
        end if;
      end if;
      if not v_bisa_pulih then
        update public.pembayaran set status = 'perlu_cek', diperbarui_pada = clock_timestamp()
        where id = v_b.id;
        insert into public.kasus_pesanan (toko_id, pesanan_id, jenis, alasan)
        values (p_toko_id, v_pesanan_id, 'sengketa_dana', 'pemulihan_tidak_tersedia')
        on conflict (toko_id, pesanan_id, jenis) where status = 'terbuka' do nothing;
        update public.pesanan set versi = v_p.versi + 1
        where id = v_pesanan_id and toko_id = p_toko_id returning * into v_p;
        perform private.catat_riwayat(p_toko_id, v_pesanan_id, v_p.versi, 'pemulihan_gagal',
          p_aktor, 'dibatalkan', 'dibatalkan', null);
        v_hasil := jsonb_build_object('bukti_id', p_bukti_id, 'pesanan_id', v_pesanan_id,
          'status', 'cocok', 'pesanan_status', 'dibatalkan',
          'pembayaran_status', 'perlu_cek', 'versi', v_p.versi, 'dipulihkan', false);
        perform private.simpan_operasi(p_toko_id, p_aktor, 'nilai_bukti', p_kunci, v_sidik, v_hasil);
        return v_hasil;
      end if;
      update public.reservasi set status = 'ditahan', diubah_pada = clock_timestamp()
      where toko_id = p_toko_id and pesanan_id = v_pesanan_id and status = 'dilepas';
      update public.pesanan set status = 'disetujui', alasan_batal = null,
        dibatalkan_pada = null, versi = v_p.versi + 1
      where id = v_pesanan_id and toko_id = p_toko_id returning * into v_p;
      perform private.catat_riwayat(p_toko_id, v_pesanan_id, v_p.versi, 'pemulihan',
        p_aktor, 'dibatalkan', 'disetujui', null);
      v_dipulihkan := true;
      v_awal := 'disetujui';
    elsif v_p.status <> 'disetujui' then
      raise exception 'status_tidak_sesuai';
    end if;

    update public.pembayaran set status = 'bukti_cocok', diperbarui_pada = clock_timestamp()
    where id = v_b.id and toko_id = p_toko_id;

    if not v_terblokir then
      perform private.mulai_produksi(p_toko_id, v_pesanan_id);
      update public.pesanan set status = 'diproses', versi = v_p.versi + 1
      where id = v_pesanan_id and toko_id = p_toko_id returning * into v_p;
    else
      update public.pesanan set versi = v_p.versi + 1
      where id = v_pesanan_id and toko_id = p_toko_id returning * into v_p;
    end if;
    v_versi := v_p.versi;
    v_status_bayar := 'bukti_cocok';
    v_status_pesanan := v_p.status;
    perform private.catat_riwayat(p_toko_id, v_pesanan_id, v_versi, 'bukti_cocok', p_aktor,
      v_awal, v_p.status, null);
    perform private.buat_notifikasi(p_toko_id, 'pembayaran', 'bukti_cocok:' || v_pesanan_id,
      v_pesanan_id, v_pelanggan_id, false);
  else
    select count(*)::integer into v_gagal from public.bukti_bayar b
    where b.toko_id = p_toko_id and b.pesanan_id = v_pesanan_id and b.status = 'tidak_cocok';
    if v_gagal >= 5 or clock_timestamp() > v_b.kedaluwarsa_pada then
      v_status_bayar := 'perlu_cek';
    else
      v_status_bayar := 'menunggu_bayar';
    end if;
    update public.pembayaran set status = v_status_bayar, diperbarui_pada = clock_timestamp()
    where id = v_b.id and toko_id = p_toko_id;
    update public.pesanan set versi = v_p.versi + 1
    where id = v_pesanan_id and toko_id = p_toko_id returning * into v_p;
    v_versi := v_p.versi;
    v_status_pesanan := v_p.status;
    perform private.catat_riwayat(p_toko_id, v_pesanan_id, v_versi, 'bukti_tidak_cocok', p_aktor,
      v_p.status, v_p.status, null);
  end if;

  v_hasil := jsonb_build_object('bukti_id', p_bukti_id, 'pesanan_id', v_pesanan_id,
    'status', p_keputusan, 'pesanan_status', v_status_pesanan,
    'pembayaran_status', v_status_bayar, 'versi', v_versi, 'dipulihkan', v_dipulihkan);
  perform private.simpan_operasi(p_toko_id, p_aktor, 'nilai_bukti', p_kunci, v_sidik, v_hasil);
  return v_hasil;
end;
$$;

create or replace function public.putuskan_pesanan_v2(
  p_toko_id uuid, p_pesanan_id uuid, p_aktor text, p_kunci text, p_versi integer,
  p_keputusan text, p_alasan text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_sidik text;
  v_ada jsonb;
  v_pelanggan_id uuid;
  v_p public.pesanan;
  v_pel public.pelanggan;
  v_b public.pembayaran;
  v_status_baru text;
  v_status_awal text;
  v_versi integer;
  v_selesai timestamptz;
  v_hasil jsonb;
  v_token text;
begin
  if p_versi is null or p_versi < 1 then raise exception 'versi_wajib'; end if;
  if p_keputusan not in ('terima', 'tolak', 'siap', 'selesai') then
    raise exception 'masukan_tidak_valid';
  end if;
  perform 1 from public.toko where id = p_toko_id for update;
  if not found then raise exception 'tidak_ditemukan'; end if;
  select pelanggan_id into v_pelanggan_id from public.pesanan
  where id = p_pesanan_id and toko_id = p_toko_id;
  if not found then raise exception 'tidak_ditemukan'; end if;

  v_sidik := md5(jsonb_build_object('toko', p_toko_id, 'pesanan', p_pesanan_id,
    'versi', p_versi, 'keputusan', p_keputusan, 'alasan', p_alasan)::text);
  v_ada := private.klaim_operasi(p_toko_id, p_aktor, 'putuskan_pesanan', p_kunci, v_sidik);
  if v_ada is not null then return v_ada; end if;

  if p_keputusan = 'terima' then
    v_hasil := private.setujui_inti(p_toko_id, p_pesanan_id, p_aktor, p_versi);
    perform private.simpan_operasi(p_toko_id, p_aktor, 'putuskan_pesanan', p_kunci, v_sidik, v_hasil);
    return v_hasil;
  end if;

  perform 1 from public.pelanggan where toko_id = p_toko_id and id = v_pelanggan_id for update;
  select * into v_p from public.pesanan where id = p_pesanan_id and toko_id = p_toko_id for update;
  select * into v_pel from public.pelanggan where toko_id = p_toko_id and id = v_pelanggan_id;
  if v_p.versi <> p_versi then raise exception 'versi_berubah'; end if;

  if p_keputusan = 'tolak' then
    if v_p.status <> 'menunggu' then raise exception 'status_tidak_sesuai'; end if;
    if coalesce(p_alasan, '') !~ '[^[:space:]]' then raise exception 'masukan_tidak_valid'; end if;
    update public.pesanan set status = 'ditolak', alasan_tolak = btrim(p_alasan),
      versi = v_p.versi + 1
    where id = p_pesanan_id and toko_id = p_toko_id returning * into v_p;
    v_versi := v_p.versi;
    perform private.catat_riwayat(p_toko_id, p_pesanan_id, v_versi, 'tolak', p_aktor,
      'menunggu', 'ditolak', btrim(p_alasan));
    perform private.buat_notifikasi(p_toko_id, 'pesanan', 'pesanan_ditolak:' || p_pesanan_id,
      p_pesanan_id, v_pelanggan_id, false);
    v_hasil := jsonb_build_object('id', p_pesanan_id, 'kode', v_p.kode, 'versi', v_versi,
      'status', 'ditolak');
  elsif p_keputusan = 'siap' then
    if v_p.status <> 'diproses' then raise exception 'status_tidak_sesuai'; end if;
    v_status_baru := case when v_p.cara_terima = 'antar' then 'siap_dikirim' else 'siap_diambil' end;
    update public.pesanan set status = v_status_baru, versi = v_p.versi + 1
    where id = p_pesanan_id and toko_id = p_toko_id returning * into v_p;
    v_versi := v_p.versi;
    perform private.catat_riwayat(p_toko_id, p_pesanan_id, v_versi, 'siap', p_aktor,
      'diproses', v_status_baru, null);
    v_hasil := jsonb_build_object('id', p_pesanan_id, 'kode', v_p.kode, 'versi', v_versi,
      'status', v_status_baru);
  else
    v_status_awal := v_p.status;
    if v_p.status not in ('siap_diambil', 'siap_dikirim') then
      raise exception 'status_tidak_sesuai';
    end if;
    if exists (select 1 from public.kasus_pesanan k
               where k.toko_id = p_toko_id and k.pesanan_id = p_pesanan_id
                 and k.status = 'terbuka' and k.jenis in ('pembatalan', 'sengketa_dana')) then
      raise exception 'status_tidak_sesuai';
    end if;
    select * into v_b from public.pembayaran
    where toko_id = p_toko_id and pesanan_id = p_pesanan_id for update;
    if not found or v_b.status not in ('saat_serah', 'bukti_cocok') then
      raise exception 'status_tidak_sesuai';
    end if;
    update public.pesanan set status = 'selesai', versi = v_p.versi + 1
    where id = p_pesanan_id and toko_id = p_toko_id returning * into v_p;
    v_versi := v_p.versi;
    v_selesai := v_p.selesai_pada;
    update public.pembayaran set status = 'lunas', lunas_pada = v_selesai,
      dana_diterima = coalesce(dana_diterima, nominal), diperbarui_pada = clock_timestamp()
    where id = v_b.id and toko_id = p_toko_id;

    if v_pel.kanal <> 'uji' then
      if not exists (select 1 from public.mutasi_penjualan m
                     where m.toko_id = p_toko_id and m.pesanan_id = p_pesanan_id
                       and m.jenis = 'penjualan') then
        insert into public.mutasi_penjualan (toko_id, pesanan_id, jenis, nilai, terjadi_pada)
        values (p_toko_id, p_pesanan_id, 'penjualan', v_p.total, v_selesai);
      end if;
      if not exists (select 1 from private.akses_dokumen a
                     where a.toko_id = p_toko_id and a.pesanan_id = p_pesanan_id
                       and a.jenis = 'nota' and a.dicabut_pada is null) then
        v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
        insert into private.akses_dokumen
          (toko_id, pesanan_id, jenis, sidik_token, berlaku_sampai)
        values (p_toko_id, p_pesanan_id, 'nota', md5(v_token),
          v_selesai + interval '30 days');
      end if;
    end if;

    perform private.catat_riwayat(p_toko_id, p_pesanan_id, v_versi, 'selesai', p_aktor,
      v_status_awal, 'selesai', null);
    perform private.buat_notifikasi(p_toko_id, 'pesanan', 'pesanan_selesai:' || p_pesanan_id,
      p_pesanan_id, v_pelanggan_id, false);
    v_hasil := jsonb_build_object('id', p_pesanan_id, 'kode', v_p.kode, 'versi', v_versi,
      'status', 'selesai', 'pembayaran_status', 'lunas');
  end if;

  perform private.simpan_operasi(p_toko_id, p_aktor, 'putuskan_pesanan', p_kunci, v_sidik, v_hasil);
  return v_hasil;
end;
$$;

create or replace function public.catat_refund_v2(
  p_toko_id uuid, p_pesanan_id uuid, p_aktor text, p_kunci text, p_versi integer,
  p_aksi text, p_refund_id uuid default null, p_nominal integer default null,
  p_alasan text default null, p_transfer_pada timestamptz default null,
  p_foto text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_sidik text;
  v_ada jsonb;
  v_pelanggan_id uuid;
  v_p public.pesanan;
  v_b public.pembayaran;
  v_r public.refund;
  v_dana integer;
  v_terpakai bigint;
  v_versi integer;
  v_hasil jsonb;
begin
  if p_versi is null or p_versi < 1 then raise exception 'versi_wajib'; end if;
  if p_aksi not in ('ajukan', 'catat', 'batal') then raise exception 'masukan_tidak_valid'; end if;
  perform 1 from public.toko where id = p_toko_id for update;
  if not found then raise exception 'tidak_ditemukan'; end if;
  select pelanggan_id into v_pelanggan_id from public.pesanan
  where id = p_pesanan_id and toko_id = p_toko_id;
  if not found then raise exception 'tidak_ditemukan'; end if;
  perform 1 from public.pelanggan where toko_id = p_toko_id and id = v_pelanggan_id for update;
  select * into v_p from public.pesanan where id = p_pesanan_id and toko_id = p_toko_id for update;
  select * into v_b from public.pembayaran where toko_id = p_toko_id and pesanan_id = p_pesanan_id
  for update;

  v_sidik := md5(jsonb_build_object('toko', p_toko_id, 'pesanan', p_pesanan_id,
    'versi', p_versi, 'aksi', p_aksi, 'refund', p_refund_id, 'nominal', p_nominal,
    'alasan', p_alasan, 'transfer', p_transfer_pada, 'foto', p_foto)::text);
  v_ada := private.klaim_operasi(p_toko_id, p_aktor, 'catat_refund', p_kunci, v_sidik);
  if v_ada is not null then return v_ada; end if;

  if v_p.versi <> p_versi then raise exception 'versi_berubah'; end if;

  if p_aksi = 'ajukan' then
    if v_p.status not in ('selesai', 'dibatalkan') then raise exception 'status_tidak_sesuai'; end if;
    if v_b.id is null then raise exception 'status_tidak_sesuai'; end if;
    if coalesce(p_nominal, 0) <= 0 then raise exception 'masukan_tidak_valid'; end if;
    if coalesce(p_alasan, '') !~ '[^[:space:]]' then raise exception 'masukan_tidak_valid'; end if;
    v_dana := coalesce(v_b.dana_diterima,
      case when v_b.status = 'lunas' then v_b.nominal else 0 end);
    select coalesce(sum(r.nominal), 0) into v_terpakai from public.refund r
    where r.toko_id = p_toko_id and r.pesanan_id = p_pesanan_id
      and r.status in ('menunggu_bukti', 'tercatat');
    if v_terpakai + p_nominal > v_dana or v_terpakai + p_nominal > v_p.total then
      raise exception 'refund_melebihi_dana';
    end if;
    insert into public.refund (toko_id, pesanan_id, nominal, alasan)
    values (p_toko_id, p_pesanan_id, p_nominal, btrim(p_alasan))
    returning * into v_r;
    update public.pesanan set versi = v_p.versi + 1
    where id = p_pesanan_id and toko_id = p_toko_id returning * into v_p;
    v_versi := v_p.versi;
    perform private.catat_riwayat(p_toko_id, p_pesanan_id, v_versi, 'refund_diajukan', p_aktor,
      v_p.status, v_p.status, btrim(p_alasan));
    perform private.buat_notifikasi(p_toko_id, 'refund', 'refund_diajukan:' || v_r.id,
      p_pesanan_id, v_pelanggan_id, true);
    v_hasil := jsonb_build_object('refund_id', v_r.id, 'pesanan_id', p_pesanan_id,
      'status', 'menunggu_bukti', 'nominal', v_r.nominal, 'versi', v_versi);
  elsif p_aksi = 'catat' then
    if p_refund_id is null then raise exception 'masukan_tidak_valid'; end if;
    select * into v_r from public.refund
    where toko_id = p_toko_id and pesanan_id = p_pesanan_id and id = p_refund_id for update;
    if not found then raise exception 'tidak_ditemukan'; end if;
    if v_r.status <> 'menunggu_bukti' then raise exception 'status_tidak_sesuai'; end if;
    if coalesce(p_foto, '') !~ '[^[:space:]]' then raise exception 'masukan_tidak_valid'; end if;
    if p_transfer_pada is null or p_transfer_pada > clock_timestamp() then
      raise exception 'masukan_tidak_valid';
    end if;
    update public.refund set status = 'tercatat', transfer_pada = p_transfer_pada,
      foto = p_foto
    where id = p_refund_id and toko_id = p_toko_id;
    if exists (select 1 from public.mutasi_penjualan m
               where m.toko_id = p_toko_id and m.pesanan_id = p_pesanan_id
                 and m.jenis = 'penjualan')
       and not exists (select 1 from public.mutasi_penjualan m
               where m.toko_id = p_toko_id and m.refund_id = p_refund_id) then
      insert into public.mutasi_penjualan
        (toko_id, pesanan_id, jenis, refund_id, nilai, terjadi_pada)
      values (p_toko_id, p_pesanan_id, 'refund', p_refund_id, -v_r.nominal, p_transfer_pada);
    end if;
    update public.pesanan set versi = v_p.versi + 1
    where id = p_pesanan_id and toko_id = p_toko_id returning * into v_p;
    v_versi := v_p.versi;
    perform private.catat_riwayat(p_toko_id, p_pesanan_id, v_versi, 'refund_tercatat', p_aktor,
      v_p.status, v_p.status, null);
    perform private.buat_notifikasi(p_toko_id, 'refund', 'refund_tercatat:' || p_refund_id,
      p_pesanan_id, v_pelanggan_id, false);
    v_hasil := jsonb_build_object('refund_id', p_refund_id, 'pesanan_id', p_pesanan_id,
      'status', 'tercatat', 'nominal', v_r.nominal, 'versi', v_versi);
  else
    if p_refund_id is null then raise exception 'masukan_tidak_valid'; end if;
    select * into v_r from public.refund
    where toko_id = p_toko_id and pesanan_id = p_pesanan_id and id = p_refund_id for update;
    if not found then raise exception 'tidak_ditemukan'; end if;
    if v_r.status <> 'menunggu_bukti' then raise exception 'status_tidak_sesuai'; end if;
    if coalesce(p_alasan, '') !~ '[^[:space:]]' then raise exception 'masukan_tidak_valid'; end if;
    update public.refund set status = 'dibatalkan', dibatalkan_pada = clock_timestamp(),
      alasan_batal = btrim(p_alasan)
    where id = p_refund_id and toko_id = p_toko_id;
    update public.pesanan set versi = v_p.versi + 1
    where id = p_pesanan_id and toko_id = p_toko_id returning * into v_p;
    v_versi := v_p.versi;
    perform private.catat_riwayat(p_toko_id, p_pesanan_id, v_versi, 'refund_dibatalkan', p_aktor,
      v_p.status, v_p.status, btrim(p_alasan));
    v_hasil := jsonb_build_object('refund_id', p_refund_id, 'pesanan_id', p_pesanan_id,
      'status', 'dibatalkan', 'nominal', v_r.nominal, 'versi', v_versi);
  end if;

  perform private.simpan_operasi(p_toko_id, p_aktor, 'catat_refund', p_kunci, v_sidik, v_hasil);
  return v_hasil;
end;
$$;

create or replace function public.kedaluwarsakan_v2(
  p_toko_id uuid, p_pesanan_id uuid, p_aktor text, p_kunci text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_sidik text;
  v_ada jsonb;
  v_pelanggan_id uuid;
  v_p public.pesanan;
  v_b public.pembayaran;
  v_versi integer;
  v_hasil jsonb;
begin
  perform 1 from public.toko where id = p_toko_id for update;
  if not found then raise exception 'tidak_ditemukan'; end if;
  select pelanggan_id into v_pelanggan_id from public.pesanan
  where id = p_pesanan_id and toko_id = p_toko_id;
  if not found then raise exception 'tidak_ditemukan'; end if;
  perform 1 from public.pelanggan where toko_id = p_toko_id and id = v_pelanggan_id for update;
  select * into v_p from public.pesanan where id = p_pesanan_id and toko_id = p_toko_id for update;
  select * into v_b from public.pembayaran where toko_id = p_toko_id and pesanan_id = p_pesanan_id
  for update;
  if not found then raise exception 'tidak_ditemukan'; end if;

  v_sidik := md5(jsonb_build_object('toko', p_toko_id, 'pesanan', p_pesanan_id)::text);
  v_ada := private.klaim_operasi(p_toko_id, p_aktor, 'kedaluwarsakan', p_kunci, v_sidik);
  if v_ada is not null then return v_ada; end if;

  if v_p.status <> 'disetujui' or v_b.status not in ('menunggu_bayar', 'memeriksa', 'perlu_cek')
     or v_b.kedaluwarsa_pada is null then
    raise exception 'status_tidak_sesuai';
  end if;
  if clock_timestamp() <= v_b.kedaluwarsa_pada then
    return jsonb_build_object('kedaluwarsa', false, 'id', p_pesanan_id, 'status', v_p.status,
      'pembayaran_status', v_b.status, 'versi', v_p.versi);
  end if;

  if exists (select 1 from public.bukti_bayar k
             where k.toko_id = p_toko_id and k.pesanan_id = p_pesanan_id
               and k.status = 'belum_dicek' and k.tepat_waktu is true) then
    if v_b.status <> 'memeriksa' then
      update public.pembayaran set status = 'memeriksa', diperbarui_pada = clock_timestamp()
      where id = v_b.id and toko_id = p_toko_id;
    end if;
    return jsonb_build_object('kedaluwarsa', false, 'id', p_pesanan_id, 'status', v_p.status,
      'pembayaran_status', 'memeriksa', 'versi', v_p.versi);
  end if;

  if exists (select 1 from public.bukti_bayar k
             where k.toko_id = p_toko_id and k.pesanan_id = p_pesanan_id
               and k.status = 'tidak_cocok' and k.tepat_waktu is true) then
    if v_b.status <> 'perlu_cek' then
      update public.pembayaran set status = 'perlu_cek', diperbarui_pada = clock_timestamp()
      where id = v_b.id and toko_id = p_toko_id;
    end if;
    return jsonb_build_object('kedaluwarsa', false, 'id', p_pesanan_id, 'status', v_p.status,
      'pembayaran_status', 'perlu_cek', 'versi', v_p.versi);
  end if;

  update public.pesanan set status = 'dibatalkan', alasan_batal = 'waktu_habis',
    versi = v_p.versi + 1
  where id = p_pesanan_id and toko_id = p_toko_id returning * into v_p;
  v_versi := v_p.versi;
  update public.pembayaran set status = 'kedaluwarsa', diperbarui_pada = clock_timestamp()
  where id = v_b.id and toko_id = p_toko_id;
  update public.reservasi set status = 'dilepas', diubah_pada = clock_timestamp()
  where toko_id = p_toko_id and pesanan_id = p_pesanan_id and status = 'ditahan';
  if exists (select 1 from public.bukti_bayar k
             where k.toko_id = p_toko_id and k.pesanan_id = p_pesanan_id
               and k.tepat_waktu is false) then
    insert into public.kasus_pesanan (toko_id, pesanan_id, jenis, alasan)
    values (p_toko_id, p_pesanan_id, 'bukti_telat', 'bukti_datang_setelah_kedaluwarsa')
    on conflict (toko_id, pesanan_id, jenis) where status = 'terbuka' do nothing;
  end if;
  perform private.catat_riwayat(p_toko_id, p_pesanan_id, v_versi, 'kedaluwarsa', p_aktor,
    'disetujui', 'dibatalkan', 'waktu_habis');
  perform private.buat_notifikasi(p_toko_id, 'pembayaran', 'pesanan_kedaluwarsa:' || p_pesanan_id,
    p_pesanan_id, v_pelanggan_id, false);

  v_hasil := jsonb_build_object('kedaluwarsa', true, 'id', p_pesanan_id, 'status', 'dibatalkan',
    'pembayaran_status', 'kedaluwarsa', 'versi', v_versi);
  perform private.simpan_operasi(p_toko_id, p_aktor, 'kedaluwarsakan', p_kunci, v_sidik, v_hasil);
  return v_hasil;
end;
$$;

-- 5. Hak eksekusi: hanya server.
revoke all on function private.cek_kapasitas(uuid, date, integer) from public, anon, authenticated;
revoke all on function private.klaim_operasi(uuid, text, text, text, text) from public, anon, authenticated;
revoke all on function private.simpan_operasi(uuid, text, text, text, text, jsonb) from public, anon, authenticated;
revoke all on function private.catat_riwayat(uuid, uuid, integer, text, text, text, text, text) from public, anon, authenticated;
revoke all on function private.buat_notifikasi(uuid, text, text, uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function private.mulai_produksi(uuid, uuid) from public, anon, authenticated;
revoke all on function private.setujui_inti(uuid, uuid, text, integer) from public, anon, authenticated;

revoke all on function public.simpan_draf_v2(uuid, uuid, text, text, date, time, text, text, text, jsonb, integer, integer) from public, anon, authenticated;
revoke all on function public.ajukan_pesanan_v2(uuid, uuid, text, text, integer) from public, anon, authenticated;
revoke all on function public.revisi_pesanan_v2(uuid, uuid, text, text, integer, text, jsonb, uuid) from public, anon, authenticated;
revoke all on function public.setujui_pesanan_v2(uuid, uuid, text, text, integer) from public, anon, authenticated;
revoke all on function public.catat_instruksi_v2(uuid, uuid, text, text, boolean, timestamptz, text, text) from public, anon, authenticated;
revoke all on function public.terima_bukti_v2(uuid, uuid, text, text, integer, text, text, uuid, text, timestamptz) from public, anon, authenticated;
revoke all on function public.nilai_bukti_v2(uuid, uuid, text, text, integer, text, text[]) from public, anon, authenticated;
revoke all on function public.putuskan_pesanan_v2(uuid, uuid, text, text, integer, text, text) from public, anon, authenticated;
revoke all on function public.catat_refund_v2(uuid, uuid, text, text, integer, text, uuid, integer, text, timestamptz, text) from public, anon, authenticated;
revoke all on function public.kedaluwarsakan_v2(uuid, uuid, text, text) from public, anon, authenticated;

grant execute on function public.simpan_draf_v2(uuid, uuid, text, text, date, time, text, text, text, jsonb, integer, integer) to service_role;
grant execute on function public.ajukan_pesanan_v2(uuid, uuid, text, text, integer) to service_role;
grant execute on function public.revisi_pesanan_v2(uuid, uuid, text, text, integer, text, jsonb, uuid) to service_role;
grant execute on function public.setujui_pesanan_v2(uuid, uuid, text, text, integer) to service_role;
grant execute on function public.catat_instruksi_v2(uuid, uuid, text, text, boolean, timestamptz, text, text) to service_role;
grant execute on function public.terima_bukti_v2(uuid, uuid, text, text, integer, text, text, uuid, text, timestamptz) to service_role;
grant execute on function public.nilai_bukti_v2(uuid, uuid, text, text, integer, text, text[]) to service_role;
grant execute on function public.putuskan_pesanan_v2(uuid, uuid, text, text, integer, text, text) to service_role;
grant execute on function public.catat_refund_v2(uuid, uuid, text, text, integer, text, uuid, integer, text, timestamptz, text) to service_role;
grant execute on function public.kedaluwarsakan_v2(uuid, uuid, text, text) to service_role;

notify pgrst, 'reload schema';
commit;
