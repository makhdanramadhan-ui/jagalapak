create or replace function public.simpan_draf_v3(
  p_toko_id uuid, p_pelanggan_id uuid, p_aktor text, p_kunci text,
  p_tanggal_ambil date, p_jam_ambil time, p_cara_terima text, p_alamat_antar text,
  p_catatan text, p_item jsonb, p_ongkir integer, p_versi integer,
  p_total_dikonfirmasi integer
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_sidik text;
  v_ada jsonb;
  v_hasil jsonb;
begin
  if p_total_dikonfirmasi is null or p_total_dikonfirmasi < 0 then
    raise exception 'masukan_tidak_valid';
  end if;
  v_sidik := md5(jsonb_build_object(
    'toko', p_toko_id, 'pelanggan', p_pelanggan_id, 'tanggal', p_tanggal_ambil,
    'jam', p_jam_ambil, 'cara', p_cara_terima, 'alamat', p_alamat_antar,
    'catatan', p_catatan, 'item', p_item, 'ongkir', p_ongkir, 'versi', p_versi,
    'total_dikonfirmasi', p_total_dikonfirmasi)::text);
  v_ada := private.klaim_operasi(p_toko_id, p_aktor, 'simpan_draf_v3', p_kunci, v_sidik);
  if v_ada is not null then return v_ada; end if;

  v_hasil := public.simpan_draf_v2(
    p_toko_id, p_pelanggan_id, p_aktor, p_kunci || ':v2',
    p_tanggal_ambil, p_jam_ambil, p_cara_terima, p_alamat_antar,
    p_catatan, p_item, p_ongkir, p_versi);
  if (v_hasil->>'total')::integer <> p_total_dikonfirmasi then
    raise exception 'harga_berubah';
  end if;
  perform private.simpan_operasi(p_toko_id, p_aktor, 'simpan_draf_v3', p_kunci, v_sidik, v_hasil);
  return v_hasil;
end;
$$;

create or replace function public.ajukan_pesanan_langsung_v2(
  p_toko_id uuid, p_pelanggan_id uuid, p_aktor text, p_kunci text,
  p_tanggal_ambil date, p_jam_ambil time, p_cara_terima text, p_alamat_antar text,
  p_catatan text, p_item jsonb, p_ongkir integer, p_versi integer,
  p_total_dikonfirmasi integer
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_sidik text;
  v_ada jsonb;
  v_draf jsonb;
  v_hasil jsonb;
begin
  if p_total_dikonfirmasi is null or p_total_dikonfirmasi < 0 then
    raise exception 'masukan_tidak_valid';
  end if;
  v_sidik := md5(jsonb_build_object(
    'toko', p_toko_id, 'pelanggan', p_pelanggan_id, 'tanggal', p_tanggal_ambil,
    'jam', p_jam_ambil, 'cara', p_cara_terima, 'alamat', p_alamat_antar,
    'catatan', p_catatan, 'item', p_item, 'ongkir', p_ongkir, 'versi', p_versi,
    'total_dikonfirmasi', p_total_dikonfirmasi)::text);
  v_ada := private.klaim_operasi(p_toko_id, p_aktor, 'ajukan_pesanan_langsung', p_kunci, v_sidik);
  if v_ada is not null then return v_ada; end if;

  v_draf := public.simpan_draf_v3(
    p_toko_id, p_pelanggan_id, p_aktor, p_kunci || ':draf',
    p_tanggal_ambil, p_jam_ambil, p_cara_terima, p_alamat_antar,
    p_catatan, p_item, p_ongkir, p_versi, p_total_dikonfirmasi);
  v_hasil := public.ajukan_pesanan_v2(
    p_toko_id, (v_draf->>'id')::uuid, p_aktor, p_kunci || ':ajukan',
    (v_draf->>'versi')::integer);
  perform private.simpan_operasi(p_toko_id, p_aktor, 'ajukan_pesanan_langsung', p_kunci, v_sidik, v_hasil);
  return v_hasil;
end;
$$;

revoke all on function public.simpan_draf_v3(uuid, uuid, text, text, date, time, text, text, text, jsonb, integer, integer, integer) from public, anon, authenticated;
revoke all on function public.ajukan_pesanan_langsung_v2(uuid, uuid, text, text, date, time, text, text, text, jsonb, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.simpan_draf_v3(uuid, uuid, text, text, date, time, text, text, text, jsonb, integer, integer, integer) to service_role;
grant execute on function public.ajukan_pesanan_langsung_v2(uuid, uuid, text, text, date, time, text, text, text, jsonb, integer, integer, integer) to service_role;
