-- Audit read-only Phase 5.4 (pemeriksaan bukti & sengketa).
select json_build_object(
  'bagian', 'pemeriksaan_dan_sengketa',
  'fungsi_ada', json_build_object(
    'periksa_bukti_v2', to_regprocedure('public.periksa_bukti_v2(uuid,uuid,uuid,text,text,integer,text,text)') is not null,
    'sengketa_dana_v2', to_regprocedure('public.sengketa_dana_v2(uuid,uuid,text,text,integer,text,text)') is not null,
    'kaitkan_bukti_v2', to_regprocedure('public.kaitkan_bukti_v2(uuid,uuid,uuid,text,text,integer,text,text)') is not null,
    'kandidat_bukti_v2', to_regprocedure('public.kandidat_bukti_v2(uuid,uuid)') is not null
  ),
  'sengketa_terbuka', (
    select count(*) from public.kasus_pesanan where jenis = 'sengketa_dana' and status = 'terbuka'
  ),
  'ambigu_terbuka', (
    select count(*) from public.kasus_pesanan where jenis = 'bukti_ambigu' and status = 'terbuka'
  ),
  'tinjau_foto_tertunda', (
    select count(*) from private.pekerjaan where jenis = 'tinjau_foto' and status = 'perlu_cek'
  )
)::text as hasil;
