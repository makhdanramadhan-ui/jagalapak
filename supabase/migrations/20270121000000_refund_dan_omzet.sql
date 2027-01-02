-- Kuelola Phase 5.5: pengajuan refund dengan dana_diterima dan penutupan notifikasi refund.
begin;

drop function if exists public.catat_refund_v2(
  uuid, uuid, text, text, integer, text, uuid, integer, text, timestamptz, text
);

create function public.catat_refund_v2(
  p_toko_id uuid, p_pesanan_id uuid, p_aktor text, p_kunci text, p_versi integer,
  p_aksi text, p_refund_id uuid default null, p_nominal integer default null,
  p_alasan text default null, p_transfer_pada timestamptz default null,
  p_foto text default null, p_dana_diterima integer default null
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
  if p_aktor is null or p_aktor not in ('penjual', 'penjual:' || p_toko_id::text) then
    raise exception 'masukan_tidak_valid';
  end if;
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
    'alasan', p_alasan, 'transfer', p_transfer_pada, 'foto', p_foto,
    'dana', p_dana_diterima)::text);
  v_ada := private.klaim_operasi(p_toko_id, p_aktor, 'catat_refund', p_kunci, v_sidik);
  if v_ada is not null then return v_ada; end if;

  if v_p.versi <> p_versi then raise exception 'versi_berubah'; end if;

  if p_aksi = 'ajukan' then
    if v_p.status not in ('selesai', 'dibatalkan') then raise exception 'status_tidak_sesuai'; end if;
    if v_b.id is null then raise exception 'status_tidak_sesuai'; end if;
    if coalesce(p_nominal, 0) <= 0 then raise exception 'masukan_tidak_valid'; end if;
    if p_dana_diterima is not null and p_dana_diterima < 0 then raise exception 'masukan_tidak_valid'; end if;
    if coalesce(p_alasan, '') !~ '[^[:space:]]' then raise exception 'masukan_tidak_valid'; end if;

    v_dana := coalesce(
      v_b.dana_diterima,
      case when v_b.status = 'lunas' then v_b.nominal else coalesce(p_dana_diterima, 0) end
    );
    select coalesce(sum(r.nominal), 0) into v_terpakai from public.refund r
    where r.toko_id = p_toko_id and r.pesanan_id = p_pesanan_id
      and r.status in ('menunggu_bukti', 'tercatat');
    if v_terpakai + p_nominal > v_dana or v_terpakai + p_nominal > v_p.total then
      raise exception 'refund_melebihi_dana';
    end if;

    if v_b.dana_diterima is null and p_dana_diterima is not null then
      update public.pembayaran set
        dana_diterima = v_dana,
        diperbarui_pada = clock_timestamp()
      where id = v_b.id and toko_id = p_toko_id;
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
    update public.notifikasi set selesai_pada = clock_timestamp()
    where toko_id = p_toko_id and kunci_peristiwa = 'refund_diajukan:' || p_refund_id
      and perlu_tindakan and selesai_pada is null;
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
    update public.notifikasi set selesai_pada = clock_timestamp()
    where toko_id = p_toko_id and kunci_peristiwa = 'refund_diajukan:' || p_refund_id
      and perlu_tindakan and selesai_pada is null;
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

revoke all on function public.catat_refund_v2(
  uuid, uuid, text, text, integer, text, uuid, integer, text, timestamptz, text, integer
) from public, anon, authenticated;
grant execute on function public.catat_refund_v2(
  uuid, uuid, text, text, integer, text, uuid, integer, text, timestamptz, text, integer
) to service_role;

notify pgrst, 'reload schema';
commit;
