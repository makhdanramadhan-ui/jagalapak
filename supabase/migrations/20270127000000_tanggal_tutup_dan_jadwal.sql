-- Phase 6.4: Tanggal tutup atomik dengan daftar pesanan terdampak dan
-- pemeriksaan hari_buka konsisten pada trigger pesanan.
begin;

create or replace function private.cek_tanggal(
  p_toko uuid,
  p_tanggal date,
  p_preorder boolean
) returns void
language plpgsql
set search_path = ''
as $$
declare
  hari_ini date := (clock_timestamp() at time zone 'Asia/Jakarta')::date;
  toko public.toko;
begin
  if p_tanggal is null or not isfinite(p_tanggal) or p_tanggal < hari_ini then
    raise exception 'tanggal_terlalu_dekat';
  end if;
  if exists (select 1 from public.tanggal_tutup where toko_id = p_toko and tanggal = p_tanggal) then
    raise exception 'tanggal_tutup';
  end if;
  select * into strict toko from public.toko where id = p_toko;
  if toko.hari_buka is not null
     and array_length(toko.hari_buka, 1) > 0
     and not (extract(dow from p_tanggal)::smallint = any(toko.hari_buka)) then
    raise exception 'tanggal_tutup';
  end if;
  if p_preorder then
    if toko.minimal_hari_pesan is null or p_tanggal - hari_ini < toko.minimal_hari_pesan then
      raise exception 'tanggal_terlalu_dekat';
    end if;
    perform private.cek_kapasitas(p_toko, p_tanggal, toko.kapasitas_harian);
  end if;
end;
$$;

create or replace function public.simpan_tanggal_tutup_v3(
  p_toko_id uuid,
  p_tanggal date,
  p_alasan text default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tutup public.tanggal_tutup;
  v_alasan text := nullif(trim(coalesce(p_alasan, '')), '');
  v_terdampak jsonb;
begin
  if p_tanggal is null or not isfinite(p_tanggal) then
    raise exception 'masukan_tidak_valid';
  end if;

  -- Serialisasi terhadap pengajuan/revisi pesanan pada toko yang sama.
  perform 1 from public.toko where id = p_toko_id for update;
  if not found then
    raise exception 'tidak_ditemukan';
  end if;

  insert into public.tanggal_tutup (toko_id, tanggal, alasan)
  values (p_toko_id, p_tanggal, v_alasan)
  on conflict (toko_id, tanggal) do update
    set alasan = excluded.alasan
  returning * into v_tutup;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', p.id,
        'kode', p.kode,
        'status', p.status,
        'cara_terima', p.cara_terima,
        'pelanggan_nama', c.nama,
        'tautan', '/dashboard/pesanan/' || p.id::text
      )
      order by p.jam_ambil nulls last, p.dibuat_pada, p.id
    ),
    '[]'::jsonb
  )
  into v_terdampak
  from public.pesanan p
  join public.pelanggan c on c.toko_id = p.toko_id and c.id = p.pelanggan_id
  where p.toko_id = p_toko_id
    and p.tanggal_ambil = p_tanggal
    and p.status in ('menunggu', 'disetujui', 'diproses', 'siap_diambil', 'siap_dikirim')
    and c.kanal <> 'uji';

  return jsonb_build_object(
    'toko_id', v_tutup.toko_id,
    'tanggal', v_tutup.tanggal,
    'alasan', v_tutup.alasan,
    'pesanan_terdampak', v_terdampak
  );
end;
$$;

revoke all on function public.simpan_tanggal_tutup_v3(uuid, date, text) from public, anon, authenticated;
grant execute on function public.simpan_tanggal_tutup_v3(uuid, date, text) to service_role;

notify pgrst, 'reload schema';
commit;
