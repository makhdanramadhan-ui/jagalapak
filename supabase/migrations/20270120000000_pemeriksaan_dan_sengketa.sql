-- Kuelola Phase 5.4: pemeriksaan bukti manual, pengaitan bukti ambigu, dan sengketa dana.
begin;

-- 1. Daftar kandidat foto belum terikat untuk satu pesanan (dibaca server).
create or replace function public.kandidat_bukti_v2(
  p_toko_id uuid, p_pesanan_id uuid
) returns table (
  pesan_id uuid, foto text, dikirim_pada timestamptz, alasan text
) language sql security definer set search_path = '' as $$
  select
    (j.referensi->>'pesan_id')::uuid as pesan_id,
    j.referensi->>'foto' as foto,
    (j.referensi->>'waktu')::timestamptz as dikirim_pada,
    coalesce(j.galat, 'bukti_ambigu') as alasan
  from private.pekerjaan j
  where j.toko_id = p_toko_id
    and j.jenis = 'tinjau_foto'
    and j.status = 'perlu_cek'
    and exists (
      select 1
      from jsonb_array_elements_text(coalesce(j.referensi->'kandidat', '[]'::jsonb)) k(id)
      where k.id = p_pesanan_id::text
    )
    and not exists (
      select 1 from public.bukti_bayar b
      where b.toko_id = p_toko_id and b.pesan_id = (j.referensi->>'pesan_id')::uuid
    )
  order by j.dibuat_pada desc;
$$;

-- 2. Pemeriksaan bukti manual oleh penjual (terima / tolak).
create or replace function public.periksa_bukti_v2(
  p_toko_id uuid, p_pesanan_id uuid, p_bukti_id uuid,
  p_aktor text, p_kunci text, p_versi integer,
  p_keputusan text, p_alasan text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_sidik text;
  v_ada jsonb;
  v_p public.pesanan;
  v_b public.pembayaran;
  v_bukti public.bukti_bayar;
  v_pel public.pelanggan;
  v_t public.toko;
  v_item record;
  v_prod public.produk;
  v_ditahan integer;
  v_preorder boolean;
  v_uji boolean;
  v_status_awal text;
  v_versi integer;
  v_hasil jsonb;
  v_alasan text;
begin
  if p_versi is null or p_versi < 1 then raise exception 'versi_wajib'; end if;
  if p_aktor is null or p_aktor <> 'penjual:' || p_toko_id::text then
    raise exception 'masukan_tidak_valid';
  end if;
  if p_keputusan not in ('terima', 'tolak') then raise exception 'masukan_tidak_valid'; end if;
  v_alasan := nullif(trim(coalesce(p_alasan, '')), '');
  if v_alasan is null then raise exception 'masukan_tidak_valid'; end if;

  select * into v_t from public.toko where id = p_toko_id for update;
  if not found then raise exception 'tidak_ditemukan'; end if;
  select * into v_p from public.pesanan
  where id = p_pesanan_id and toko_id = p_toko_id for update;
  if not found then raise exception 'tidak_ditemukan'; end if;
  select * into v_pel from public.pelanggan
  where id = v_p.pelanggan_id and toko_id = p_toko_id for update;
  select * into v_b from public.pembayaran
  where pesanan_id = p_pesanan_id and toko_id = p_toko_id for update;
  if not found then raise exception 'status_tidak_sesuai'; end if;
  select * into v_bukti from public.bukti_bayar
  where id = p_bukti_id and toko_id = p_toko_id and pesanan_id = p_pesanan_id for update;
  if not found then raise exception 'tidak_ditemukan'; end if;

  v_sidik := md5(jsonb_build_object(
    'toko', p_toko_id, 'pesanan', p_pesanan_id, 'bukti', p_bukti_id,
    'versi', p_versi, 'keputusan', p_keputusan, 'alasan', v_alasan
  )::text);
  v_ada := private.klaim_operasi(p_toko_id, p_aktor, 'periksa_bukti', p_kunci, v_sidik);
  if v_ada is not null then return v_ada; end if;

  if v_p.versi <> p_versi then raise exception 'versi_berubah'; end if;
  if v_p.perlu_rekonsiliasi then raise exception 'status_tidak_sesuai'; end if;

  if exists (
    select 1 from public.kasus_pesanan k
    where k.toko_id = p_toko_id and k.pesanan_id = p_pesanan_id
      and k.status = 'terbuka' and k.jenis = 'pembatalan'
  ) then
    raise exception 'status_tidak_sesuai';
  end if;

  v_status_awal := v_p.status;

  if p_keputusan = 'terima' then
    if v_p.status = 'disetujui' then
      if v_b.status not in ('menunggu_bayar', 'memeriksa', 'perlu_cek') then
        raise exception 'status_tidak_sesuai';
      end if;
    elsif v_p.status = 'dibatalkan' and v_p.alasan_batal = 'waktu_habis' and v_bukti.tepat_waktu is true then
      v_uji := v_pel.kanal = 'uji';
      select exists (
        select 1 from public.pesanan_item i
        where i.pesanan_id = p_pesanan_id and i.cara_jual = 'preorder'
      ) into v_preorder;
      perform private.cek_tanggal(p_toko_id, v_p.tanggal_ambil, v_t.hari_buka,
        case when v_preorder then v_t.minimal_hari_pesan else 0 end);
      if v_preorder then
        perform private.cek_kapasitas(p_toko_id, v_p.tanggal_ambil, v_t.kapasitas_harian);
      end if;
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
    else
      raise exception 'status_tidak_sesuai';
    end if;

    update public.bukti_bayar set
      status = 'cocok',
      dinilai_pada = clock_timestamp(),
      temuan = array_append(coalesce(temuan, array[]::text[]), 'Diterima penjual: ' || v_alasan)
    where id = p_bukti_id and toko_id = p_toko_id;

    perform private.mulai_produksi(p_toko_id, p_pesanan_id);

    update public.pesanan set
      status = 'diproses',
      alasan_batal = null,
      dibatalkan_pada = null,
      versi = v_p.versi + 1
    where id = p_pesanan_id and toko_id = p_toko_id
    returning * into v_p;
    v_versi := v_p.versi;

    update public.pembayaran set
      status = 'bukti_cocok',
      diperbarui_pada = clock_timestamp()
    where id = v_b.id and toko_id = p_toko_id;

    update public.kasus_pesanan set
      status = 'ditutup',
      ditutup_pada = clock_timestamp()
    where toko_id = p_toko_id and pesanan_id = p_pesanan_id
      and status = 'terbuka' and jenis in ('sengketa_dana', 'bukti_ambigu', 'bukti_telat');

    update public.notifikasi set selesai_pada = clock_timestamp()
    where toko_id = p_toko_id and pesanan_id = p_pesanan_id
      and perlu_tindakan and selesai_pada is null;

    perform private.catat_riwayat(p_toko_id, p_pesanan_id, v_versi, 'periksa_bukti_terima', p_aktor,
      v_status_awal, 'diproses', v_alasan);
    v_hasil := jsonb_build_object(
      'id', p_pesanan_id, 'kode', v_p.kode, 'versi', v_versi,
      'status', 'diproses', 'pembayaran_status', 'bukti_cocok'
    );
  else
    if v_p.status <> 'disetujui' or v_b.status not in ('menunggu_bayar', 'memeriksa', 'perlu_cek') then
      raise exception 'status_tidak_sesuai';
    end if;

    update public.bukti_bayar set
      status = 'tidak_cocok',
      dinilai_pada = clock_timestamp(),
      temuan = array_append(coalesce(temuan, array[]::text[]), 'Ditolak penjual: ' || v_alasan)
    where id = p_bukti_id and toko_id = p_toko_id;

    update public.pembayaran set
      status = 'perlu_cek',
      diperbarui_pada = clock_timestamp()
    where id = v_b.id and toko_id = p_toko_id;

    update public.pesanan set versi = v_p.versi + 1
    where id = p_pesanan_id and toko_id = p_toko_id
    returning * into v_p;
    v_versi := v_p.versi;

    perform private.catat_riwayat(p_toko_id, p_pesanan_id, v_versi, 'periksa_bukti_tolak', p_aktor,
      v_status_awal, v_p.status, v_alasan);
    v_hasil := jsonb_build_object(
      'id', p_pesanan_id, 'kode', v_p.kode, 'versi', v_versi,
      'status', v_p.status, 'pembayaran_status', 'perlu_cek'
    );
  end if;

  perform private.simpan_operasi(p_toko_id, p_aktor, 'periksa_bukti', p_kunci, v_sidik, v_hasil);
  return v_hasil;
end;
$$;

-- 3. Buka / tutup sengketa dana oleh penjual.
create or replace function public.sengketa_dana_v2(
  p_toko_id uuid, p_pesanan_id uuid, p_aktor text, p_kunci text,
  p_versi integer, p_keputusan text, p_alasan text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_sidik text;
  v_ada jsonb;
  v_p public.pesanan;
  v_versi integer;
  v_alasan text;
  v_hasil jsonb;
begin
  if p_versi is null or p_versi < 1 then raise exception 'versi_wajib'; end if;
  if p_aktor is null or p_aktor <> 'penjual:' || p_toko_id::text then
    raise exception 'masukan_tidak_valid';
  end if;
  if p_keputusan not in ('buka', 'tutup') then raise exception 'masukan_tidak_valid'; end if;
  v_alasan := nullif(trim(coalesce(p_alasan, '')), '');
  if v_alasan is null then raise exception 'masukan_tidak_valid'; end if;

  perform 1 from public.toko where id = p_toko_id for update;
  if not found then raise exception 'tidak_ditemukan'; end if;
  select * into v_p from public.pesanan
  where id = p_pesanan_id and toko_id = p_toko_id for update;
  if not found then raise exception 'tidak_ditemukan'; end if;
  perform 1 from public.pelanggan where id = v_p.pelanggan_id and toko_id = p_toko_id for update;

  v_sidik := md5(jsonb_build_object(
    'toko', p_toko_id, 'pesanan', p_pesanan_id, 'versi', p_versi,
    'keputusan', p_keputusan, 'alasan', v_alasan
  )::text);
  v_ada := private.klaim_operasi(p_toko_id, p_aktor, 'sengketa_dana', p_kunci, v_sidik);
  if v_ada is not null then return v_ada; end if;

  if v_p.versi <> p_versi then raise exception 'versi_berubah'; end if;
  if v_p.status in ('draf', 'ditolak', 'dibatalkan', 'selesai') then
    raise exception 'status_tidak_sesuai';
  end if;

  if p_keputusan = 'buka' then
    insert into public.kasus_pesanan (toko_id, pesanan_id, jenis, alasan)
    values (p_toko_id, p_pesanan_id, 'sengketa_dana', v_alasan)
    on conflict (toko_id, pesanan_id, jenis) where status = 'terbuka'
    do update set alasan = excluded.alasan;

    update public.pesanan set versi = v_p.versi + 1
    where id = p_pesanan_id and toko_id = p_toko_id
    returning versi into v_versi;

    perform private.buat_notifikasi(p_toko_id, 'pembayaran',
      'sengketa_dana:' || p_pesanan_id || ':' || v_versi, p_pesanan_id, v_p.pelanggan_id, true);
    perform private.catat_riwayat(p_toko_id, p_pesanan_id, v_versi, 'sengketa_buka', p_aktor,
      v_p.status, v_p.status, v_alasan);
  else
    update public.kasus_pesanan set
      status = 'ditutup',
      ditutup_pada = clock_timestamp()
    where toko_id = p_toko_id and pesanan_id = p_pesanan_id
      and jenis = 'sengketa_dana' and status = 'terbuka';
    if not found then raise exception 'status_tidak_sesuai'; end if;

    update public.pesanan set versi = v_p.versi + 1
    where id = p_pesanan_id and toko_id = p_toko_id
    returning versi into v_versi;

    if not exists (
      select 1 from public.kasus_pesanan k
      where k.toko_id = p_toko_id and k.pesanan_id = p_pesanan_id and k.status = 'terbuka'
    ) then
      update public.notifikasi set selesai_pada = clock_timestamp()
      where toko_id = p_toko_id and pesanan_id = p_pesanan_id
        and perlu_tindakan and selesai_pada is null;
    end if;

    perform private.catat_riwayat(p_toko_id, p_pesanan_id, v_versi, 'sengketa_tutup', p_aktor,
      v_p.status, v_p.status, v_alasan);
  end if;

  v_hasil := jsonb_build_object(
    'id', p_pesanan_id, 'kode', v_p.kode, 'versi', v_versi, 'status', v_p.status, 'keputusan', p_keputusan
  );
  perform private.simpan_operasi(p_toko_id, p_aktor, 'sengketa_dana', p_kunci, v_sidik, v_hasil);
  return v_hasil;
end;
$$;

-- 4. Kaitkan / keluarkan foto bukti ambigu ke pesanan yang tepat.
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

  -- Kunci seluruh kandidat dan target secara konsisten untuk mencegah pemindahan paralel.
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
      p_toko_id, p_pesanan_id, v_p.pelanggan_id, md5(v_foto || ':' || p_pesan_id::text), v_foto, p_pesan_id,
      'memeriksa', array['Dikaitkan penjual: ' || v_alasan], v_waktu, clock_timestamp(), v_tepat, v_coba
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

revoke all on function public.kandidat_bukti_v2(uuid, uuid) from public, anon, authenticated;
grant execute on function public.kandidat_bukti_v2(uuid, uuid) to service_role;
revoke all on function public.periksa_bukti_v2(uuid, uuid, uuid, text, text, integer, text, text) from public, anon, authenticated;
grant execute on function public.periksa_bukti_v2(uuid, uuid, uuid, text, text, integer, text, text) to service_role;
revoke all on function public.sengketa_dana_v2(uuid, uuid, text, text, integer, text, text) from public, anon, authenticated;
grant execute on function public.sengketa_dana_v2(uuid, uuid, text, text, integer, text, text) to service_role;
revoke all on function public.kaitkan_bukti_v2(uuid, uuid, uuid, text, text, integer, text, text) from public, anon, authenticated;
grant execute on function public.kaitkan_bukti_v2(uuid, uuid, uuid, text, text, integer, text, text) to service_role;

notify pgrst, 'reload schema';
commit;
