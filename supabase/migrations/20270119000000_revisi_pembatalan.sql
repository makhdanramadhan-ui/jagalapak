-- Phase 5.3: pembatalan pelanggan dan keputusan penjual.
-- Aditif terhadap data lama. Varian revisi tetap memakai revisi_pesanan_v2.
begin;

alter table public.kasus_pesanan
  add column if not exists keputusan_pembatalan text,
  add column if not exists alasan_penjual text,
  add column if not exists pesan_persetujuan_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.kasus_pesanan'::regclass
      and conname = 'kasus_keputusan_pembatalan_check'
  ) then
    alter table public.kasus_pesanan
      add constraint kasus_keputusan_pembatalan_check
      check (keputusan_pembatalan is null
        or keputusan_pembatalan in ('tolak', 'jadwal_ulang', 'batalkan'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.kasus_pesanan'::regclass
      and conname = 'kasus_alasan_penjual_check'
  ) then
    alter table public.kasus_pesanan
      add constraint kasus_alasan_penjual_check
      check (alasan_penjual is null or alasan_penjual ~ '[^[:space:]]');
  end if;
end $$;

create index if not exists kasus_pembatalan_terbuka
  on public.kasus_pesanan (toko_id, pesanan_id)
  where status = 'terbuka' and jenis = 'pembatalan';

create or replace function private.hentikan_pekerjaan(
  p_toko_id uuid, p_pesanan_id uuid
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_jumlah integer;
begin
  update private.pekerjaan
  set status = 'perlu_cek', galat = coalesce(galat, 'pesanan_dibatalkan'),
    dikunci_sampai = null, sewa = null, diperbarui_pada = clock_timestamp()
  where toko_id = p_toko_id
    and referensi ->> 'pesanan_id' = p_pesanan_id::text
    and status in ('siap', 'berjalan');
  get diagnostics v_jumlah = row_count;
  return v_jumlah;
end;
$$;

create or replace function private.lepas_alokasi(
  p_toko_id uuid, p_pesanan_id uuid, p_pulihkan_stok boolean
) returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.reservasi;
  v_stok_dipulihkan boolean := false;
begin
  for r in
    select * from public.reservasi
    where toko_id = p_toko_id and pesanan_id = p_pesanan_id
      and status in ('ditahan', 'digunakan')
    order by jenis, produk_id nulls first, id
    for update
  loop
    if r.status = 'digunakan' and r.jenis = 'stok' and p_pulihkan_stok then
      update public.produk
      set stok = stok + r.jumlah
      where toko_id = p_toko_id and id = r.produk_id;
      v_stok_dipulihkan := true;
    end if;
    update public.reservasi
    set status = 'dilepas', diubah_pada = clock_timestamp()
    where id = r.id;
  end loop;
  if v_stok_dipulihkan then
    perform private.buat_notifikasi(p_toko_id, 'pesanan',
      'stok_perlu_dicek:' || p_pesanan_id, p_pesanan_id, null, true);
  end if;
end;
$$;

-- Pembeli dapat membatalkan sendiri draf, pesanan menunggu, atau pesanan
-- di muka yang belum punya bukti dan belum masuk produksi. Selain itu dibuat
-- kasus penjual tanpa mengubah pesanan.
create or replace function public.batalkan_pesanan_v2(
  p_toko_id uuid, p_pesanan_id uuid, p_pelanggan_id uuid,
  p_aktor text, p_kunci text, p_versi integer
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_sidik text;
  v_ada jsonb;
  v_p public.pesanan;
  v_b public.pembayaran;
  v_k public.kasus_pesanan;
  v_versi integer;
  v_hasil jsonb;
  v_langsung boolean;
  v_status_awal text;
  v_kasus_id uuid;
begin
  if p_versi is null or p_versi < 1 then raise exception 'versi_wajib'; end if;
  if p_pelanggan_id is null or p_aktor is null
     or p_aktor not in ('agen:' || p_pelanggan_id::text, 'pelanggan:' || p_pelanggan_id::text) then
    raise exception 'masukan_tidak_valid';
  end if;
  perform 1 from public.toko where id = p_toko_id for update;
  if not found then raise exception 'tidak_ditemukan'; end if;
  perform 1 from public.pelanggan
    where toko_id = p_toko_id and id = p_pelanggan_id for update;
  if not found then raise exception 'tidak_ditemukan'; end if;
  select * into v_p from public.pesanan
    where toko_id = p_toko_id and pelanggan_id = p_pelanggan_id and id = p_pesanan_id
    for update;
  if not found then raise exception 'tidak_ditemukan'; end if;
  select * into v_b from public.pembayaran
    where toko_id = p_toko_id and pesanan_id = p_pesanan_id for update;

  v_sidik := md5(jsonb_build_object('toko', p_toko_id, 'pesanan', p_pesanan_id,
    'pelanggan', p_pelanggan_id, 'versi', p_versi)::text);
  v_ada := private.klaim_operasi(p_toko_id, p_aktor, 'batalkan_pesanan', p_kunci, v_sidik);
  if v_ada is not null then return v_ada; end if;

  if v_p.versi <> p_versi then raise exception 'versi_berubah'; end if;

  if v_p.status = 'dibatalkan' then
    v_hasil := jsonb_build_object('id', v_p.id, 'kode', v_p.kode, 'status', v_p.status,
      'versi', v_p.versi, 'langsung', true, 'kasus', false);
    perform private.simpan_operasi(p_toko_id, p_aktor, 'batalkan_pesanan', p_kunci, v_sidik, v_hasil);
    return v_hasil;
  end if;
  if v_p.status in ('selesai', 'ditolak') then raise exception 'status_tidak_sesuai'; end if;

  v_langsung := v_p.status = 'draf'
    or (
      v_p.status = 'menunggu'
      and not exists (
        select 1 from public.bukti_bayar k
        where k.toko_id = p_toko_id and k.pesanan_id = p_pesanan_id
      )
      and not exists (
        select 1 from public.reservasi r
        where r.toko_id = p_toko_id and r.pesanan_id = p_pesanan_id and r.status = 'digunakan'
      )
    )
    or (
      v_p.status = 'disetujui' and v_b.id is not null and v_b.metode = 'di_muka'
      and v_b.status in ('belum_ditagih', 'menunggu_bayar', 'kedaluwarsa')
      and not exists (
        select 1 from public.bukti_bayar k
        where k.toko_id = p_toko_id and k.pesanan_id = p_pesanan_id
      )
      and not exists (
        select 1 from public.reservasi r
        where r.toko_id = p_toko_id and r.pesanan_id = p_pesanan_id and r.status = 'digunakan'
      )
    );

  if v_langsung then
    v_status_awal := v_p.status;
    update public.revisi_pesanan set status = 'gugur'
      where toko_id = p_toko_id and pesanan_id = p_pesanan_id and status = 'diusulkan';
    if v_b.id is not null then
      update public.pembayaran set status = 'dibatalkan', diperbarui_pada = clock_timestamp()
        where toko_id = p_toko_id and id = v_b.id;
    end if;
    perform private.lepas_alokasi(p_toko_id, p_pesanan_id, false);
    perform private.hentikan_pekerjaan(p_toko_id, p_pesanan_id);
    update public.pesanan set status = 'dibatalkan', alasan_batal = 'pembatalan_pembeli',
      dibatalkan_pada = clock_timestamp(), nota_terkirim = false,
      versi = v_p.versi + 1
      where toko_id = p_toko_id and id = p_pesanan_id returning * into v_p;
    v_versi := v_p.versi;
    perform private.catat_riwayat(p_toko_id, p_pesanan_id, v_versi, 'batalkan', p_aktor,
      v_status_awal, 'dibatalkan', 'pembatalan_pembeli');
    perform private.buat_notifikasi(p_toko_id, 'pesanan',
      'pembatalan_pembeli:' || p_pesanan_id, p_pesanan_id, p_pelanggan_id, false);
    v_hasil := jsonb_build_object('id', v_p.id, 'kode', v_p.kode, 'status', v_p.status,
      'versi', v_versi, 'langsung', true, 'kasus', false);
  else
    select * into v_k from public.kasus_pesanan
    where toko_id = p_toko_id and pesanan_id = p_pesanan_id
      and jenis = 'pembatalan' and status = 'terbuka'
    limit 1 for update;
    if found then
      v_hasil := jsonb_build_object('id', v_p.id, 'kode', v_p.kode, 'status', v_p.status,
        'versi', v_p.versi, 'langsung', false, 'kasus', true, 'kasus_id', v_k.id);
      perform private.simpan_operasi(p_toko_id, p_aktor, 'batalkan_pesanan', p_kunci, v_sidik, v_hasil);
      return v_hasil;
    end if;
    insert into public.kasus_pesanan (toko_id, pesanan_id, jenis, alasan)
      values (p_toko_id, p_pesanan_id, 'pembatalan', 'permintaan_pembeli')
      returning * into v_k;
    v_kasus_id := v_k.id;
    update public.pesanan set versi = v_p.versi + 1
      where toko_id = p_toko_id and id = p_pesanan_id returning * into v_p;
    v_versi := v_p.versi;
    perform private.catat_riwayat(p_toko_id, p_pesanan_id, v_versi, 'pembatalan_diminta',
      p_aktor, v_p.status, v_p.status, 'permintaan_pembeli');
    perform private.buat_notifikasi(p_toko_id, 'pesanan',
      'pembatalan_diminta:' || p_pesanan_id || ':' || v_versi,
      p_pesanan_id, p_pelanggan_id, true);
    v_hasil := jsonb_build_object('id', v_p.id, 'kode', v_p.kode, 'status', v_p.status,
      'versi', v_versi, 'langsung', false, 'kasus', true, 'kasus_id', v_kasus_id);
  end if;

  perform private.simpan_operasi(p_toko_id, p_aktor, 'batalkan_pesanan', p_kunci, v_sidik, v_hasil);
  return v_hasil;
end;
$$;

create or replace function public.putuskan_pembatalan_v2(
  p_toko_id uuid, p_pesanan_id uuid, p_aktor text, p_kunci text, p_versi integer,
  p_keputusan text, p_alasan text default null, p_dana_diterima integer default null,
  p_nominal_refund integer default null, p_tanggal_ambil date default null,
  p_jam_ambil time default null, p_pesan_persetujuan_id uuid default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_sidik text;
  v_ada jsonb;
  v_t public.toko;
  v_pelanggan_id uuid;
  v_p public.pesanan;
  v_b public.pembayaran;
  v_k public.kasus_pesanan;
  v_pesan public.pesan;
  v_r public.refund;
  v_slot public.reservasi;
  v_versi integer;
  v_hasil jsonb;
  v_sekarang timestamp;
  v_hari_ini date;
  v_hari smallint;
  v_isi text;
  v_preorder boolean;
  v_terpakai bigint;
  v_refund_id uuid;
  v_status_awal text;
begin
  if p_versi is null or p_versi < 1 then raise exception 'versi_wajib'; end if;
  if p_keputusan not in ('tolak', 'jadwal_ulang', 'batalkan') then
    raise exception 'masukan_tidak_valid';
  end if;
  if coalesce(p_alasan, '') !~ '[^[:space:]]' then raise exception 'masukan_tidak_valid'; end if;
  if p_aktor is distinct from 'penjual:' || p_toko_id::text then
    raise exception 'masukan_tidak_valid';
  end if;

  perform 1 from public.toko where id = p_toko_id for update;
  select * into v_t from public.toko where id = p_toko_id;
  if not found then raise exception 'tidak_ditemukan'; end if;
  select pelanggan_id into v_pelanggan_id from public.pesanan
    where toko_id = p_toko_id and id = p_pesanan_id;
  if not found then raise exception 'tidak_ditemukan'; end if;
  perform 1 from public.pelanggan where toko_id = p_toko_id and id = v_pelanggan_id for update;
  select * into v_p from public.pesanan
    where toko_id = p_toko_id and id = p_pesanan_id for update;
  select * into v_b from public.pembayaran
    where toko_id = p_toko_id and pesanan_id = p_pesanan_id for update;

  v_sidik := md5(jsonb_build_object('toko', p_toko_id, 'pesanan', p_pesanan_id,
    'versi', p_versi, 'keputusan', p_keputusan, 'alasan', p_alasan,
    'dana', p_dana_diterima, 'refund', p_nominal_refund,
    'tanggal', p_tanggal_ambil, 'jam', p_jam_ambil, 'pesan', p_pesan_persetujuan_id)::text);
  v_ada := private.klaim_operasi(p_toko_id, p_aktor, 'putuskan_pembatalan', p_kunci, v_sidik);
  if v_ada is not null then return v_ada; end if;

  if v_p.versi <> p_versi then raise exception 'versi_berubah'; end if;
  if v_p.status not in ('disetujui', 'diproses', 'siap_diambil', 'siap_dikirim') then
    raise exception 'status_tidak_sesuai';
  end if;

  select * into v_k from public.kasus_pesanan
    where toko_id = p_toko_id and pesanan_id = p_pesanan_id
      and jenis = 'pembatalan' and status = 'terbuka'
    order by dibuat_pada desc limit 1 for update;
  if not found then raise exception 'tidak_ditemukan'; end if;

  if p_keputusan = 'tolak' then
    update public.kasus_pesanan
      set status = 'ditutup', ditutup_pada = clock_timestamp(),
        keputusan_pembatalan = 'tolak', alasan_penjual = btrim(p_alasan)
      where toko_id = p_toko_id and id = v_k.id;
    update public.pesanan set versi = v_p.versi + 1
      where toko_id = p_toko_id and id = p_pesanan_id returning * into v_p;
    v_versi := v_p.versi;
    perform private.catat_riwayat(p_toko_id, p_pesanan_id, v_versi,
      'pembatalan_ditolak', p_aktor, v_p.status, v_p.status, btrim(p_alasan));
    v_hasil := jsonb_build_object('id', v_p.id, 'kode', v_p.kode, 'status', v_p.status,
      'versi', v_versi, 'keputusan', 'tolak', 'kasus_status', 'ditutup');

  elsif p_keputusan = 'jadwal_ulang' then
    if p_tanggal_ambil is null or p_jam_ambil is null or p_pesan_persetujuan_id is null then
      raise exception 'masukan_tidak_valid';
    end if;
    select * into v_pesan from public.pesan
      where toko_id = p_toko_id and pelanggan_id = v_pelanggan_id
        and id = p_pesan_persetujuan_id and arah = 'masuk'
      for share;
    if not found then raise exception 'masukan_tidak_valid'; end if;
    if coalesce(v_pesan.waktu_kanal, v_pesan.diterima_pada, v_pesan.dibuat_pada) < v_k.dibuat_pada then
      raise exception 'masukan_tidak_valid';
    end if;
    v_isi := lower(coalesce(v_pesan.isi, ''));
    if position(to_char(p_tanggal_ambil, 'YYYY-MM-DD') in v_isi) = 0
       or (position(to_char(p_jam_ambil, 'HH24:MI') in v_isi) = 0
           and position(to_char(p_jam_ambil, 'HH24.MI') in v_isi) = 0) then
      raise exception 'masukan_tidak_valid';
    end if;

    v_sekarang := statement_timestamp() at time zone 'Asia/Jakarta';
    v_hari_ini := v_sekarang::date;
    if p_tanggal_ambil < v_hari_ini
       or (p_tanggal_ambil = v_hari_ini and p_jam_ambil <= v_sekarang::time) then
      raise exception 'tanggal_terlalu_dekat';
    end if;
    if exists (select 1 from public.tanggal_tutup tt
               where tt.toko_id = p_toko_id and tt.tanggal = p_tanggal_ambil) then
      raise exception 'tanggal_tutup';
    end if;
    if v_t.buka_pukul is not null then
      v_hari := extract(dow from p_tanggal_ambil)::smallint;
      if not (v_hari = any(v_t.hari_buka)) then raise exception 'tanggal_tutup'; end if;
      if p_jam_ambil < v_t.buka_pukul or p_jam_ambil >= v_t.tutup_pukul then
        raise exception 'jam_tidak_sah';
      end if;
    end if;

    v_preorder := exists (
      select 1 from public.pesanan_item i
      where i.pesanan_id = p_pesanan_id and i.cara_jual = 'preorder'
    );
    if v_preorder and v_t.kapasitas_harian is not null then
      select count(*) into v_terpakai from public.reservasi r
        where r.toko_id = p_toko_id and r.jenis = 'slot' and r.tanggal = p_tanggal_ambil
          and r.status in ('ditahan', 'digunakan') and r.pesanan_id <> p_pesanan_id;
      if v_terpakai >= v_t.kapasitas_harian then raise exception 'tanggal_penuh'; end if;
    end if;

    select * into v_slot from public.reservasi
      where toko_id = p_toko_id and pesanan_id = p_pesanan_id and jenis = 'slot'
      for update;
    if found then
      update public.reservasi set tanggal = p_tanggal_ambil, diubah_pada = clock_timestamp()
        where id = v_slot.id;
    elsif v_preorder then
      insert into public.reservasi
        (toko_id, pesanan_id, jenis, tanggal, jumlah, status)
      values (p_toko_id, p_pesanan_id, 'slot', p_tanggal_ambil, 1,
        case when v_p.status = 'disetujui' then 'ditahan' else 'digunakan' end);
    end if;

    update public.kasus_pesanan
      set status = 'ditutup', ditutup_pada = clock_timestamp(),
        keputusan_pembatalan = 'jadwal_ulang', alasan_penjual = btrim(p_alasan),
        pesan_persetujuan_id = p_pesan_persetujuan_id
      where toko_id = p_toko_id and id = v_k.id;
    update public.pesanan
      set tanggal_ambil = p_tanggal_ambil, jam_ambil = p_jam_ambil,
        versi = v_p.versi + 1
      where toko_id = p_toko_id and id = p_pesanan_id returning * into v_p;
    v_versi := v_p.versi;
    perform private.catat_riwayat(p_toko_id, p_pesanan_id, v_versi,
      'pembatalan_jadwal_ulang', p_aktor, v_p.status, v_p.status, btrim(p_alasan));
    v_hasil := jsonb_build_object('id', v_p.id, 'kode', v_p.kode, 'status', v_p.status,
      'versi', v_versi, 'keputusan', 'jadwal_ulang', 'kasus_status', 'ditutup',
      'tanggal_ambil', v_p.tanggal_ambil, 'jam_ambil', v_p.jam_ambil);

  else
    if p_dana_diterima is null or p_nominal_refund is null
       or p_dana_diterima < 0 or p_dana_diterima > v_p.total
       or p_nominal_refund < 0 or p_nominal_refund > p_dana_diterima then
      raise exception 'masukan_tidak_valid';
    end if;
    if v_b.id is not null and v_b.dana_diterima is not null
       and v_b.dana_diterima <> p_dana_diterima then
      raise exception 'masukan_tidak_valid';
    end if;
    select coalesce(sum(r.nominal), 0) into v_terpakai from public.refund r
      where r.toko_id = p_toko_id and r.pesanan_id = p_pesanan_id
        and r.status in ('menunggu_bukti', 'tercatat');
    if v_terpakai + p_nominal_refund > p_dana_diterima
       or v_terpakai + p_nominal_refund > v_p.total then
      raise exception 'refund_melebihi_dana';
    end if;

    if p_nominal_refund > 0 then
      insert into public.refund (toko_id, pesanan_id, nominal, alasan)
        values (p_toko_id, p_pesanan_id, p_nominal_refund,
          'pembatalan: ' || btrim(p_alasan))
        returning * into v_r;
      v_refund_id := v_r.id;
    end if;

    if v_b.id is not null then
      update public.pembayaran
        set status = 'dibatalkan', dana_diterima = p_dana_diterima,
          diperbarui_pada = clock_timestamp()
        where toko_id = p_toko_id and id = v_b.id;
    end if;
    v_status_awal := v_p.status;
    perform private.lepas_alokasi(p_toko_id, p_pesanan_id, true);
    perform private.hentikan_pekerjaan(p_toko_id, p_pesanan_id);
    update public.pesanan
      set status = 'dibatalkan', alasan_batal = btrim(p_alasan),
        dibatalkan_pada = clock_timestamp(), nota_terkirim = false,
        versi = v_p.versi + 1
      where toko_id = p_toko_id and id = p_pesanan_id returning * into v_p;
    v_versi := v_p.versi;
    update public.kasus_pesanan
      set status = 'ditutup', ditutup_pada = clock_timestamp(),
        keputusan_pembatalan = 'batalkan', alasan_penjual = btrim(p_alasan),
        dana_diterima = p_dana_diterima
      where toko_id = p_toko_id and id = v_k.id;
    perform private.catat_riwayat(p_toko_id, p_pesanan_id, v_versi,
      'pembatalan_disetujui', p_aktor, v_status_awal, 'dibatalkan', btrim(p_alasan));
    perform private.buat_notifikasi(p_toko_id, 'pesanan',
      'pembatalan_disetujui:' || p_pesanan_id, p_pesanan_id, v_pelanggan_id, false);
    v_hasil := jsonb_build_object('id', v_p.id, 'kode', v_p.kode, 'status', v_p.status,
      'versi', v_versi, 'keputusan', 'batalkan', 'kasus_status', 'ditutup',
      'refund_id', v_refund_id, 'nominal_refund', p_nominal_refund);
  end if;

  perform private.simpan_operasi(p_toko_id, p_aktor, 'putuskan_pembatalan', p_kunci, v_sidik, v_hasil);
  return v_hasil;
end;
$$;

revoke all on function private.hentikan_pekerjaan(uuid, uuid) from public, anon, authenticated;
revoke all on function private.lepas_alokasi(uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function public.batalkan_pesanan_v2(uuid, uuid, uuid, text, text, integer) from public, anon, authenticated;
revoke all on function public.putuskan_pembatalan_v2(uuid, uuid, text, text, integer, text, text, integer, integer, date, time, uuid) from public, anon, authenticated;

grant execute on function public.batalkan_pesanan_v2(uuid, uuid, uuid, text, text, integer) to service_role;
grant execute on function public.putuskan_pembatalan_v2(uuid, uuid, text, text, integer, text, text, integer, integer, date, time, uuid) to service_role;

notify pgrst, 'reload schema';
commit;
