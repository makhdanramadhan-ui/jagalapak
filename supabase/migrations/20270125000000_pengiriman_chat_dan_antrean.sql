-- Phase 6.2: Pengiriman chat idempoten (web/foto), antrean balasan penjual,
-- serta penanganan hasil meragukan tanpa pengiriman ulang buta.
begin;

-- 1. Simpan pesan masuk web/uji dengan kunci idempotensi per toko & pelanggan (sesi).
create or replace function public.simpan_pesan_web_v3(
  p_toko_id uuid,
  p_pelanggan_id uuid,
  p_isi text,
  p_kunci uuid,
  p_sidik text,
  p_akun text,
  p_foto_masuk boolean default false,
  p_waktu timestamptz default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_aktor text;
  v_op jsonb;
  v_waktu timestamptz;
  v_pesan_id uuid;
  v_hasil jsonb;
begin
  if p_kunci is null or nullif(trim(p_sidik), '') is null or nullif(trim(p_akun), '') is null then
    raise exception 'masukan_tidak_valid';
  end if;

  perform 1 from public.pelanggan
  where toko_id = p_toko_id and id = p_pelanggan_id
  for update;
  if not found then
    raise exception 'tidak_ditemukan';
  end if;

  v_aktor := 'pelanggan:' || p_pelanggan_id::text;
  v_op := private.klaim_operasi(p_toko_id, v_aktor, 'pesan_web', p_kunci::text, p_sidik);
  if v_op is not null then
    return jsonb_build_object(
      'baru', false,
      'id', v_op->>'id',
      'waktu', v_op->>'waktu'
    );
  end if;

  v_waktu := coalesce(p_waktu, clock_timestamp());

  insert into public.pesan (
    toko_id, pelanggan_id, arah, isi,
    id_pesan_kanal, waktu_kanal, akun_kanal,
    status_kirim, foto_masuk
  )
  values (
    p_toko_id, p_pelanggan_id, 'masuk', p_isi,
    (case when p_foto_masuk then 'foto:' else 'pesan:' end) || p_kunci::text,
    v_waktu, p_akun,
    'diterima', p_foto_masuk
  )
  returning id, coalesce(waktu_kanal, diterima_pada) into v_pesan_id, v_waktu;

  v_hasil := jsonb_build_object('id', v_pesan_id, 'waktu', v_waktu);
  perform private.simpan_operasi(p_toko_id, v_aktor, 'pesan_web', p_kunci::text, p_sidik, v_hasil);

  return jsonb_build_object('baru', true, 'id', v_pesan_id, 'waktu', v_waktu);
end;
$$;

-- 2. Catat niat balasan penjual + tutup_percakapan_v3 dalam satu transaksi dan antrekan ke private.pekerjaan.
create or replace function public.kirim_balasan_v3(
  p_toko_id uuid,
  p_pelanggan_id uuid,
  p_isi text,
  p_kunci uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_isi text := trim(coalesce(p_isi, ''));
  v_aktor text := 'penjual:' || p_toko_id::text;
  v_sidik text;
  v_op jsonb;
  v_pekerjaan_id uuid;
  v_hasil jsonb;
begin
  if p_kunci is null or v_isi = '' then
    raise exception 'masukan_tidak_valid';
  end if;

  perform 1 from public.pelanggan
  where toko_id = p_toko_id and id = p_pelanggan_id
  for update;
  if not found then
    raise exception 'tidak_ditemukan';
  end if;

  v_sidik := md5(jsonb_build_array(p_pelanggan_id, v_isi)::text);
  v_op := private.klaim_operasi(p_toko_id, v_aktor, 'kirim_balasan', p_kunci::text, v_sidik);
  if v_op is not null then
    return v_op || jsonb_build_object('baru', false);
  end if;

  perform public.tutup_percakapan_v3(p_toko_id, p_pelanggan_id);

  insert into private.pekerjaan (toko_id, jenis, kunci_unik, referensi)
  values (
    p_toko_id,
    'kirim_balasan',
    p_kunci::text,
    jsonb_build_object('pelanggan_id', p_pelanggan_id, 'isi', v_isi)
  )
  on conflict (toko_id, jenis, kunci_unik) do update
    set diperbarui_pada = private.pekerjaan.diperbarui_pada
  returning id into v_pekerjaan_id;

  v_hasil := jsonb_build_object('pekerjaan_id', v_pekerjaan_id);
  perform private.simpan_operasi(p_toko_id, v_aktor, 'kirim_balasan', p_kunci::text, v_sidik, v_hasil);

  return v_hasil || jsonb_build_object('baru', true);
end;
$$;

-- 3. Perluas klaim_kiriman_v2 dan hasil_kiriman_v2 untuk mendukung jenis kirim_balasan.
create or replace function public.klaim_kiriman_v2() returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  j private.pekerjaan;
  p public.pesanan;
  b public.pembayaran;
  c public.pelanggan;
begin
  select * into j from private.pekerjaan
    where jenis in ('kirim_instruksi', 'kirim_nota', 'kirim_balasan') and
      ((status = 'siap' and tersedia_pada <= now()) or (status = 'berjalan' and dikunci_sampai < now()))
    order by tersedia_pada, id limit 1 for update skip locked;
  if not found then return '{}'::jsonb; end if;

  if j.jenis = 'kirim_balasan' then
    select * into c from public.pelanggan
    where toko_id = j.toko_id and id = (j.referensi->>'pelanggan_id')::uuid;
    if c.id is null or nullif(trim(j.referensi->>'isi'), '') is null then
      update private.pekerjaan set status = 'perlu_cek', galat = 'tidak_berlaku', sewa = null where id = j.id;
      return '{}'::jsonb;
    end if;
    if j.status = 'berjalan' then
      -- Sewa habis dapat berarti kanal sudah menerima balasan penjual. Minta rekonsiliasi.
      update private.pekerjaan set status = 'perlu_cek', sewa = null, galat = 'tak_pasti' where id = j.id;
      perform private.buat_notifikasi(
        j.toko_id,
        'kirim_balasan_periksa',
        'kirim_balasan_periksa:' || j.id,
        null,
        c.id,
        true
      );
      return '{}'::jsonb;
    end if;
    update private.pekerjaan
    set status = 'berjalan', sewa = gen_random_uuid(),
        dikunci_sampai = now() + interval '90 seconds', diperbarui_pada = now()
    where id = j.id
    returning * into j;
    return jsonb_build_object(
      'id', j.id,
      'toko', j.toko_id,
      'pelanggan', c.id,
      'kanal', c.kanal,
      'jenis', j.jenis,
      'sewa', j.sewa,
      'isi', j.referensi->>'isi'
    );
  end if;

  select * into p from public.pesanan where toko_id = j.toko_id and id = (j.referensi->>'pesanan_id')::uuid;
  select * into b from public.pembayaran where toko_id = j.toko_id and pesanan_id = p.id;
  select * into c from public.pelanggan where toko_id = j.toko_id and id = p.pelanggan_id;
  if p.id is null or p.perlu_rekonsiliasi or c.id is null or b.id is null
    or (j.jenis = 'kirim_instruksi' and (p.status <> 'disetujui' or b.status <> 'belum_ditagih'
      or b.metode <> 'di_muka' or j.referensi->>'pembayaran_id' is distinct from b.id::text))
    or (j.jenis = 'kirim_nota' and (c.kanal = 'uji' or not public.nota_sah_v2(p.token_nota)
      or not exists(select from private.akses_dokumen where toko_id = j.toko_id and pesanan_id = p.id
        and id::text = j.referensi->>'akses_id' and dicabut_pada is null))) then
    update private.pekerjaan set status = 'perlu_cek', galat = 'tidak_berlaku', sewa = null where id = j.id;
    if p.id is not null and not p.perlu_rekonsiliasi then perform private.tinjau_v21(p, j.jenis || '_tidak_berlaku'); end if;
    return '{}'::jsonb;
  end if;
  if j.status = 'berjalan' or (j.jenis = 'kirim_instruksi' and private.lampau_v21(p)) then
    -- Sewa habis dapat berarti penyedia sudah menerima kiriman. Jangan kirim ulang membabi buta.
    update private.pekerjaan set status = 'perlu_cek', sewa = null,
      galat = case when j.status = 'berjalan' then 'tak_pasti' else 'jadwal' end where id = j.id;
    perform private.tinjau_v21(p, j.jenis || '_periksa', case when j.status = 'siap' then 'jadwal' end);
    return '{}'::jsonb;
  end if;
  update private.pekerjaan set status = 'berjalan', sewa = gen_random_uuid(),
    dikunci_sampai = now() + interval '90 seconds', diperbarui_pada = now() where id = j.id returning * into j;
  return jsonb_build_object('id', j.id, 'toko', p.toko_id, 'pelanggan', c.id, 'kanal', c.kanal,
    'jenis', j.jenis, 'sewa', j.sewa, 'kode', p.kode, 'total', b.nominal, 'durasi', b.durasi_detik,
    'tujuan', b.tujuan_snapshot, 'token', case when j.jenis = 'kirim_nota' then p.token_nota end);
end;
$$;

create or replace function public.hasil_kiriman_v2(
  p_toko uuid,
  p_id uuid,
  p_sewa uuid,
  p_hasil text,
  p_isi text,
  p_foto text,
  p_eksternal text,
  p_waktu timestamptz
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  j private.pekerjaan;
  p public.pesanan;
  c public.pelanggan;
  ok boolean := p_hasil = 'sukses';
  waktu timestamptz;
  pesan uuid := gen_random_uuid();
begin
  perform 1 from public.toko where id = p_toko for update;
  select * into j from private.pekerjaan where toko_id = p_toko and id = p_id for update;
  if not found or j.jenis not in ('kirim_instruksi', 'kirim_nota', 'kirim_balasan') then
    raise exception 'tidak_ditemukan';
  end if;
  if j.sewa is null or j.sewa is distinct from p_sewa or j.status <> 'berjalan' then
    return jsonb_build_object('dicatat', false);
  end if;

  if j.jenis = 'kirim_balasan' then
    select * into strict c from public.pelanggan where toko_id = p_toko and id = (j.referensi->>'pelanggan_id')::uuid;
    if p_hasil is null or p_hasil not in ('sukses', 'ditolak', 'tak_pasti') then
      raise exception 'status_tidak_sesuai';
    end if;
    if ok then
      if c.kanal in ('web', 'uji') then
        waktu := clock_timestamp();
      else
        if nullif(trim(p_eksternal), '') is null or p_waktu is null then raise exception 'masukan_tidak_valid'; end if;
        waktu := p_waktu;
      end if;
      insert into public.pesan(id, toko_id, pelanggan_id, arah, isi, foto_url, status_kirim, id_pesan_kanal, akun_kanal, waktu_kanal)
        values (pesan, p_toko, c.id, 'keluar', coalesce(nullif(p_isi, ''), j.referensi->>'isi'), p_foto, 'terkirim', p_eksternal, c.kanal, waktu);
    end if;
    update private.pekerjaan set sewa = null, dikunci_sampai = null, coba = j.coba + 1,
      status = case when ok then 'berhasil' when p_hasil = 'ditolak' and j.coba < 2 then 'siap' else 'perlu_cek' end,
      tersedia_pada = now() + interval '30 seconds' * (j.coba + 1),
      galat = nullif(p_hasil, 'sukses'), id_eksternal = case when ok then coalesce(p_eksternal, pesan::text) end,
      diperbarui_pada = now() where id = j.id returning * into j;
    if j.status = 'perlu_cek' then
      perform private.buat_notifikasi(
        p_toko,
        'kirim_balasan_' || j.galat,
        'kirim_balasan_' || j.galat || ':' || j.id,
        null,
        c.id,
        true
      );
    end if;
    return jsonb_build_object('dicatat', true, 'status', j.status);
  end if;

  select * into strict p from public.pesanan where toko_id = p_toko and id = (j.referensi->>'pesanan_id')::uuid;
  select * into strict c from public.pelanggan where toko_id = p_toko and id = p.pelanggan_id;
  if p.perlu_rekonsiliasi or p_hasil is null or p_hasil not in ('sukses', 'ditolak', 'tak_pasti') then
    raise exception 'status_tidak_sesuai';
  end if;
  if ok then
    if c.kanal in ('web', 'uji') then waktu := clock_timestamp();
    else
      if nullif(trim(p_eksternal), '') is null or p_waktu is null then raise exception 'masukan_tidak_valid'; end if;
      waktu := p_waktu;
    end if;
    insert into public.pesan(id, toko_id, pelanggan_id, arah, isi, foto_url, status_kirim, id_pesan_kanal, akun_kanal, waktu_kanal)
      values (pesan, p_toko, c.id, 'keluar', p_isi, p_foto, 'terkirim', p_eksternal, c.kanal, waktu);
  end if;
  if j.jenis = 'kirim_instruksi' then
    perform public.catat_instruksi_v2(p_toko, (j.referensi->>'pembayaran_id')::uuid, 'sistem:cron',
      p_sewa::text, ok, waktu, coalesce(p_eksternal, pesan::text), nullif(p_hasil, 'sukses'));
  elsif ok then
    if not public.nota_sah_v2(p.token_nota) then raise exception 'status_tidak_sesuai'; end if;
    update public.pesanan set nota_terkirim = true where toko_id = p_toko and id = p.id;
  end if;
  update private.pekerjaan set sewa = null, dikunci_sampai = null, coba = j.coba + 1,
    status = case when ok then 'berhasil' when p_hasil = 'ditolak' and j.coba < 2 then 'siap' else 'perlu_cek' end,
    tersedia_pada = now() + interval '30 seconds' * (j.coba + 1),
    galat = nullif(p_hasil, 'sukses'), id_eksternal = case when ok then coalesce(p_eksternal, pesan::text) end,
    diperbarui_pada = now() where id = j.id returning * into j;
  if j.status = 'perlu_cek' then perform private.tinjau_v21(p, j.jenis || '_' || j.galat); end if;
  return jsonb_build_object('dicatat', true, 'status', j.status);
end;
$$;

revoke all on function public.simpan_pesan_web_v3(uuid, uuid, text, uuid, text, text, boolean, timestamptz) from public, anon, authenticated;
grant execute on function public.simpan_pesan_web_v3(uuid, uuid, text, uuid, text, text, boolean, timestamptz) to service_role;

revoke all on function public.kirim_balasan_v3(uuid, uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.kirim_balasan_v3(uuid, uuid, text, uuid) to service_role;

notify pgrst, 'reload schema';
commit;
