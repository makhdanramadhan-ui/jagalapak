-- Audit read-only Phase 5.5 (refund dan omzet).
select json_build_object(
  'bagian', 'refund_dan_omzet',
  'catat_refund_v2_ada', to_regprocedure(
    'public.catat_refund_v2(uuid,uuid,text,text,integer,text,uuid,integer,text,timestamptz,text,integer)'
  ) is not null,
  'refund_menunggu_bukti', (
    select count(*) from public.refund where status = 'menunggu_bukti'
  ),
  'refund_tercatat', (
    select count(*) from public.refund where status = 'tercatat'
  ),
  'mutasi_refund', (
    select count(*) from public.mutasi_penjualan where jenis = 'refund'
  ),
  'mutasi_refund_tanpa_penjualan_asal', (
    select count(*) from public.mutasi_penjualan m
    where m.jenis = 'refund'
      and not exists (
        select 1 from public.mutasi_penjualan p
        where p.toko_id = m.toko_id and p.pesanan_id = m.pesanan_id and p.jenis = 'penjualan'
      )
  )
)::text as hasil;
