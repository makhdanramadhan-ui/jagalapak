-- Audit read-only Phase 5.6 (pelacakan, nota digital, dan PDF).
select json_build_object(
  'bagian', 'pelacakan_dan_nota',
  'kolom_token_lacak', exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'pesanan' and column_name = 'token_lacak'
  ),
  'lacak_pesanan_v2_ada', to_regprocedure('public.lacak_pesanan_v2(text)') is not null,
  'akses_lacak_aktif', (
    select count(*) from private.akses_dokumen where jenis = 'lacak' and dicabut_pada is null
  ),
  'akses_nota_aktif', (
    select count(*) from private.akses_dokumen where jenis = 'nota' and dicabut_pada is null
  ),
  'pesanan_aktif_tanpa_lacak', (
    select count(*) from public.pesanan
    where not perlu_rekonsiliasi
      and status in ('disetujui', 'diproses', 'siap_diambil', 'siap_dikirim')
      and token_lacak is null
  )
)::text as hasil;
