# Laporan Phase 5.4 — Pemeriksaan pembayaran dan sengketa

Branch: `backend/fase-5-4` (dari `origin/main` `3ce3514`).

## Perubahan utama

1. **Migrasi aditif [20270120000000_pemeriksaan_dan_sengketa.sql](supabase/migrations/20270120000000_pemeriksaan_dan_sengketa.sql)** (hanya `service_role`):
   - `public.periksa_bukti_v2`: menerima atau menolak bukti pembayaran secara manual. Penerimaan pada pembatalan `waktu_habis` hanya memulihkan pesanan bila `tepat_waktu = true` dan jadwal/kapasitas/stok masih tersedia; produksi langsung dimulai dan kasus/notifikasi terkait ditutup. Penolakan manual menandai bukti `tidak_cocok` tanpa menambah hitungan percobaan AI dan menahan pesanan di status `perlu_cek`.
   - `public.sengketa_dana_v2`: membuka atau menutup kasus `sengketa_dana` pada pesanan aktif, memblokir penyelesaian pesanan selama sengketa terbuka, dan memperbarui `notifikasi`.
   - `public.kaitkan_bukti_v2` & `public.kandidat_bukti_v2`: membaca foto kandidat `tinjau_foto` yang belum terikat, mengunci seluruh kandidat secara konsisten, serta mengaitkan atau mengeluarkan foto dari pesanan dengan perlindungan `bukti_sudah_dipakai`.
2. **4 Endpoint API baru** di `app/api/pesanan/[id]/`:
   - `kirim-instruksi/route.ts` (`POST`, `Versi` + `Idempotency-Key`)
   - `kaitkan-bukti/route.ts` (`POST`, `TautkanBukti` + `Idempotency-Key`)
   - `periksa-bukti/route.ts` (`POST`, `PeriksaBukti` + `Idempotency-Key`)
   - `sengketa/route.ts` (`POST`, `Sengketa` + `Idempotency-Key`)
3. **Layanan & UI dashboard:**
   - [lib/db/pesanan.ts](lib/db/pesanan.ts): `detailPesanan` memuat `kandidat_bukti`, ditambah `kirimUlangInstruksi`, `kaitkanBukti`, `periksaBukti`, dan `putuskanSengketa`.
   - [lib/db/bukti.ts](lib/db/bukti.ts): mendukung signed URL untuk foto kandidat yang tersimpan di folder `${tokoId}/${pesanId}/`.
   - [lib/kiriman.ts](lib/kiriman.ts): mengekspor `susunInstruksi` untuk dipakai bersama antara worker dan `kirimUlangInstruksi`.
   - [app/dashboard/pesanan/[id]/detail-pesanan.tsx](app/dashboard/pesanan/%5Bid%5D/detail-pesanan.tsx): tombol kirim ulang instruksi bayar, panel foto kandidat belum terikat (`kaitkan`/`keluarkan`), panel pemeriksaan bukti manual (`terima`/`tolak`), dan panel sengketa dana (`buka`/`tutup`, memblokir tombol selesai saat terbuka).
4. **Tes & audit:** [lib/db/pemeriksaan-sengketa.test.ts](lib/db/pemeriksaan-sengketa.test.ts) dan [supabase/audit-pemeriksaan-sengketa-fase-5-4.sql](supabase/audit-pemeriksaan-sengketa-fase-5-4.sql).

## Status verifikasi

- Sesuai arahan pengguna, **belum dijalankan lint/typecheck/test/build/SQL lokal**; validasi otomatis akan berjalan di GitHub Actions CI setelah push/PR.
- **Belum diterapkan ke production:** jalankan `20270120000000_pemeriksaan_dan_sengketa.sql` di SQL Editor Supabase production sebelum merge PR ke `main`.
