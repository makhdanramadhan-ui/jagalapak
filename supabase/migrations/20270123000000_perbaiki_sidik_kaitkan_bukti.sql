-- Kuelola Phase 5.7: gunakan SHA-256 hex 64 karakter untuk sidik bukti_bayar pada kaitkan_bukti_v2.
begin;

create or replace function public.kaitkan_bukti_v2(
  p_toko_id uuid, p_pesanan_id uuid, p_pesan_id uuid,
  p_aktor text, p_kunci text, p_versi integer,
  p_keputusan text, p_alasan text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_sidik text;
  v_ada jsonb;
  v_job private.pekerjaan;
  v_pesan public.pesan;
  v_p public.pesanan;
  v_b public.pembayaran;
  v_kandidat uuid[];
  v_sisa uuid[];
  v_k uuid;
  v_foto text;
  v_waktu timestamptz;
  v_coba smallint;
  v_tepat boolean;
  v_bukti_id uuid;
  v_versi integer;
  v_alasan text;
  v_hasil jsonb;
begin
  if p_versi is null or p_versi < 1 then raise exception 'versi_wajib'; end if;
  if p_aktor is null or p_aktor <> 'penjual:' || p_toko_id::text then
    raise exception 'masukan_tidak_valid';
  end if;
  if p_keputusan not in ('kaitkan', 'keluarkan') then raise exception 'masukan_tidak_valid'; end if;
  v_alasan := nullif(trim(coalesce(p_alasan, '')), '');
  if v_alasan is null then raise exception 'masukan_tidak_valid'; end if;

  perform 1 from public.toko where id = p_toko_id for update;
  if not found then raise exception 'tidak_ditemukan'; end if;

  select * into v_job from private.pekerjaan
  where toko_id = p_toko_id and jenis = 'tinjau_foto' and kunci_unik = p_pesan_id::text
  for update;
  if not found then raise exception 'tidak_ditemukan'; end if;

  select * into v_pesan from public.pesan
  where toko_id = p_toko_id and id = p_pesan_id and arah = 'masuk';
  if not found then raise exception 'tidak_ditemukan'; end if;

  select array_agg(x::uuid order by x::uuid) into v_kandidat
  from jsonb_array_elements_text(coalesce(v_job.referensi->'kandidat', '[]'::jsonb)) x;
  if v_kandidat is null or not (p_pesanan_id = any(v_kandidat)) then
    raise exception 'tidak_ditemukan';
  end if;

  for v_k in select unnest(v_kandidat) order by 1 loop
    perform 1 from public.pesanan where toko_id = p_toko_id and id = v_k for update;
  end loop;

  select * into v_p from public.pesanan
  where id = p_pesanan_id and toko_id = p_toko_id and pelanggan_id = v_pesan.pelanggan_id;
  if not found then raise exception 'tidak_ditemukan'; end if;

  v_sidik := md5(jsonb_build_object(
    'toko', p_toko_id, 'pesanan', p_pesanan_id, 'pesan', p_pesan_id,
    'versi', p_versi, 'keputusan', p_keputusan, 'alasan', v_alasan
  )::text);
  v_ada := private.klaim_operasi(p_toko_id, p_aktor, 'kaitkan_bukti', p_kunci, v_sidik);
  if v_ada is not null then return v_ada; end if;

  if v_p.versi <> p_versi then raise exception 'versi_berubah'; end if;
  if v_job.status <> 'perlu_cek' then raise exception 'status_tidak_sesuai'; end if;
  if exists (
    select 1 from public.bukti_bayar b where b.toko_id = p_toko_id and b.pesan_id = p_pesan_id
  ) then
    raise exception 'bukti_sudah_dipakai';
  end if;

  if p_keputusan = 'kaitkan' then
    v_foto := nullif(trim(coalesce(v_job.referensi->>'foto', '')), '');
    if v_foto is null then raise exception 'tidak_ditemukan'; end if;
    v_waktu := coalesce((v_job.referensi->>'waktu')::timestamptz, v_pesan.waktu_kanal, v_pesan.diterima_pada);

    select * into v_b from public.pembayaran
    where toko_id = p_toko_id and pesanan_id = p_pesanan_id for update;
    if not found or v_p.status <> 'disetujui' or v_b.status not in ('menunggu_bayar', 'memeriksa', 'perlu_cek') then
      raise exception 'status_tidak_sesuai';
    end if;

    v_tepat := v_b.instruksi_terkirim_pada is not null and v_b.kedaluwarsa_pada is not null
      and v_waktu between v_b.instruksi_terkirim_pada and v_b.kedaluwarsa_pada;

    select coalesce(max(nomor_percobaan), 0)::smallint + 1 into v_coba
    from public.bukti_bayar
    where toko_id = p_toko_id and pesanan_id = p_pesanan_id;
    if v_coba > 5 then v_coba := null; end if;

    insert into public.bukti_bayar (
      toko_id, pesanan_id, pelanggan_id, sidik, foto, pesan_id,
      status, temuan, dikirim_pada, diterima_pada, tepat_waktu, nomor_percobaan
    ) values (
      p_toko_id, p_pesanan_id, v_p.pelanggan_id,
      encode(sha256(convert_to(v_foto || ':' || p_pesan_id::text, 'UTF8')), 'hex'),
      v_foto, p_pesan_id, 'belum_dicek', array['Dikaitkan penjual: ' || v_alasan],
      v_waktu, clock_timestamp(), v_tepat, v_coba
    ) returning id into v_bukti_id;

    update public.pembayaran set
      status = 'perlu_cek',
      diperbarui_pada = clock_timestamp()
    where id = v_b.id and toko_id = p_toko_id;

    update public.kasus_pesanan set
      status = 'ditutup',
      ditutup_pada = clock_timestamp()
    where toko_id = p_toko_id and pesanan_id = any(v_kandidat)
      and jenis = 'bukti_ambigu' and status = 'terbuka';

    update private.pekerjaan set
      status = 'berhasil',
      galat = null,
      diperbarui_pada = clock_timestamp()
    where id = v_job.id and toko_id = p_toko_id;

    update public.notifikasi set selesai_pada = clock_timestamp()
    where toko_id = p_toko_id and kunci_peristiwa = 'foto:' || p_pesan_id::text
      and perlu_tindakan and selesai_pada is null;

    update public.pesanan set versi = v_p.versi + 1
    where id = p_pesanan_id and toko_id = p_toko_id
    returning versi into v_versi;

    perform private.catat_riwayat(p_toko_id, p_pesanan_id, v_versi, 'kaitkan_bukti', p_aktor,
      v_p.status, v_p.status, v_alasan);
    v_hasil := jsonb_build_object(
      'id', p_pesanan_id, 'kode', v_p.kode, 'versi', v_versi,
      'bukti_id', v_bukti_id, 'keputusan', 'kaitkan'
    );
  else
    select coalesce(array_agg(x), array[]::uuid[]) into v_sisa
    from unnest(v_kandidat) x where x <> p_pesanan_id;

    update public.kasus_pesanan set
      status = 'ditutup',
      ditutup_pada = clock_timestamp()
    where toko_id = p_toko_id and pesanan_id = p_pesanan_id
      and jenis = 'bukti_ambigu' and status = 'terbuka';

    update private.pekerjaan set
      referensi = jsonb_set(referensi, '{kandidat}', to_jsonb(v_sisa)),
      status = case when coalesce(array_length(v_sisa, 1), 0) = 0 then 'berhasil' else status end,
      diperbarui_pada = clock_timestamp()
    where id = v_job.id and toko_id = p_toko_id;

    if coalesce(array_length(v_sisa, 1), 0) = 0 then
      update public.notifikasi set selesai_pada = clock_timestamp()
      where toko_id = p_toko_id and kunci_peristiwa = 'foto:' || p_pesan_id::text
        and perlu_tindakan and selesai_pada is null;
    end if;

    update public.pesanan set versi = v_p.versi + 1
    where id = p_pesanan_id and toko_id = p_toko_id
    returning versi into v_versi;

    perform private.catat_riwayat(p_toko_id, p_pesanan_id, v_versi, 'keluarkan_bukti', p_aktor,
      v_p.status, v_p.status, v_alasan);
    v_hasil := jsonb_build_object(
      'id', p_pesanan_id, 'kode', v_p.kode, 'versi', v_versi, 'keputusan', 'keluarkan'
    );
  end if;

  perform private.simpan_operasi(p_toko_id, p_aktor, 'kaitkan_bukti', p_kunci, v_sidik, v_hasil);
  return v_hasil;
end;
$$;

revoke all on function public.kaitkan_bukti_v2(uuid, uuid, uuid, text, text, integer, text, text) from public, anon, authenticated;
grant execute on function public.kaitkan_bukti_v2(uuid, uuid, uuid, text, text, integer, text, text) to service_role;

notify pgrst, 'reload schema';
commit;
