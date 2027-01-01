-- Phase 2.1. Pekerja terputus sesudah terima_bukti_v2 berhasil.
begin;
create index bukti_menunggu_penilaian on public.bukti_bayar(diterima_pada,id)
  where status='belum_dicek' and tepat_waktu and dinilai_pada is null;

-- Pertahankan pemeriksaan kedaluwarsa 20270105. Tangani status memeriksa
-- sebelum menguji tenggat agar gangguan tidak menunggu tiga jam.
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

  if v_p.perlu_rekonsiliasi or v_p.status <> 'disetujui' or v_b.status not in ('menunggu_bayar', 'memeriksa', 'perlu_cek')
     or v_b.kedaluwarsa_pada is null then
    raise exception 'status_tidak_sesuai';
  end if;
  -- Usia pemeriksaan dihitung dari pencatatan bukti, terpisah dari
  -- tenggat bayar dan waktu asli pesan. Kunci di atas juga dipakai nilai_bukti_v2.
  if v_b.status='memeriksa' then
    perform 1 from public.bukti_bayar k
      where k.toko_id=p_toko_id and k.pesanan_id=v_p.id and k.pelanggan_id=v_pelanggan_id
        and k.status='belum_dicek' and k.tepat_waktu and k.dinilai_pada is null
        and k.diterima_pada <= statement_timestamp()-interval '2 minutes'
      order by k.diterima_pada,k.id limit 1 for update;
    if found then
      update public.pembayaran set status='perlu_cek', diperbarui_pada=clock_timestamp()
        where toko_id=p_toko_id and id=v_b.id returning * into v_b;
      update public.pesanan set versi=versi+1 where toko_id=p_toko_id and id=v_p.id returning * into v_p;
      perform private.catat_riwayat(p_toko_id,v_p.id,v_p.versi,'pemeriksaan_tertunda',
        p_aktor,v_p.status,v_p.status,'belum_dinilai_dua_menit');
      perform private.tinjau_v21(v_p,'periksa_bukti','sengketa_dana');
    end if;
    return jsonb_build_object('kedaluwarsa',false,'id',v_p.id,'status',v_p.status,
      'pembayaran_status',v_b.status,'versi',v_p.versi);
  end if;
  if clock_timestamp() <= v_b.kedaluwarsa_pada then
    return jsonb_build_object('kedaluwarsa', false, 'id', p_pesanan_id, 'status', v_p.status,
      'pembayaran_status', v_b.status, 'versi', v_p.versi);
  end if;

  if exists(select from public.kasus_pesanan where toko_id=p_toko_id and pesanan_id=v_p.id and status='terbuka'
      and jenis in ('bukti_ambigu','sengketa_dana','pembatalan','jadwal')) then
    return jsonb_build_object('kedaluwarsa',false,'id',v_p.id,'status',v_p.status,'versi',v_p.versi);
  end if;
  if exists(select from public.pesan m where m.toko_id=p_toko_id and m.pelanggan_id=v_pelanggan_id
    and m.foto_masuk and m.arah='masuk'
    and coalesce(m.waktu_kanal,m.diterima_pada) between v_b.instruksi_terkirim_pada and v_b.kedaluwarsa_pada
    and not exists(select from public.bukti_bayar k where k.toko_id=m.toko_id and k.pesan_id=m.id)
    and not exists(select from private.pekerjaan j where j.toko_id=m.toko_id and j.jenis='tinjau_foto' and j.kunci_unik=m.id::text)
    and m.diterima_pada >= clock_timestamp()-interval '2 minutes') then
    return jsonb_build_object('kedaluwarsa',false,'id',v_p.id,'status',v_p.status,'versi',v_p.versi);
  end if;
  if exists(select from public.pesan m where m.toko_id=p_toko_id and m.pelanggan_id=v_pelanggan_id
    and m.foto_masuk and m.arah='masuk'
    and coalesce(m.waktu_kanal,m.diterima_pada) between v_b.instruksi_terkirim_pada and v_b.kedaluwarsa_pada
    and not exists(select from public.bukti_bayar k where k.toko_id=m.toko_id and k.pesan_id=m.id)) then
    perform private.tinjau_v21(v_p,'foto_tertunda','bukti_ambigu');
    update public.pembayaran set status='perlu_cek' where id=v_b.id;
    return jsonb_build_object('kedaluwarsa',false,'id',v_p.id,'status',v_p.status,'versi',v_p.versi);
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
    perform private.tinjau_v21(v_p,'periksa_bukti','sengketa_dana');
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

-- Pekerjaan ini punya batas sendiri supaya tidak menghabiskan kuota pembatalan.
-- Lewati toko yang sedang memproses penilaian. Cron berikutnya memeriksa ulang.
create function public.eskalasi_bukti_macet_v2() returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  kandidat record;
  hasil jsonb;
  jumlah integer := 0;
begin
  for kandidat in
    select o.toko_id, o.id from public.bukti_bayar k
    join public.pembayaran b on b.toko_id=k.toko_id and b.pesanan_id=k.pesanan_id
    join public.pesanan o on o.toko_id=k.toko_id and o.id=k.pesanan_id and o.pelanggan_id=k.pelanggan_id
    join public.toko t on t.id=o.toko_id
    where k.status='belum_dicek' and k.tepat_waktu and k.dinilai_pada is null
      and k.diterima_pada <= statement_timestamp()-interval '2 minutes'
      and b.status='memeriksa' and o.status='disetujui' and not o.perlu_rekonsiliasi
    order by k.diterima_pada,k.id limit 50 for update of t skip locked
  loop
    -- Seleksi di atas mungkin memakai snapshot sebelum penilaian selesai.
    -- Di bawah kunci toko, cek ulang agar tidak menjalankan timeout biasa.
    if exists(select from public.pembayaran b where b.toko_id=kandidat.toko_id
        and b.pesanan_id=kandidat.id and b.status='memeriksa') then
      hasil:=public.kedaluwarsakan_v2(kandidat.toko_id,kandidat.id,'sistem:pemeriksaan',gen_random_uuid()::text);
      if hasil->>'pembayaran_status'='perlu_cek' then jumlah:=jumlah+1; end if;
    end if;
  end loop;
  return jsonb_build_object('dialihkan',jumlah);
end;
$$;
revoke all on function public.eskalasi_bukti_macet_v2() from public,anon,authenticated;
grant execute on function public.eskalasi_bukti_macet_v2() to service_role;
notify pgrst,'reload schema';
commit;
