# Laporan Phase 5.6 — Pelacakan, nota digital dan PDF

Branch: `backend/fase-5-6` (dari `origin/main` `71dbb60`).

## Perubahan utama

1. **Migrasi aditif [20270122000000_pelacakan_dan_nota.sql](supabase/migrations/20270122000000_pelacakan_dan_nota.sql):**
   - Menambah `pesanan.token_lacak` unik (minimal 32 karakter), disiapkan otomatis saat pesanan disetujui/diproses dan dijaga agar tidak berubah.
   - Trigger `sinkron_akses_lacak` mencatat akses `lacak` di `private.akses_dokumen` tanpa batas waktu selama aktif, lalu menetapkan `berlaku_sampai` 30 hari (atau 2 menit untuk kanal `uji`) saat mencapai status akhir (`selesai`, `ditolak`, `dibatalkan`).
   - Melakukan backfill `token_lacak` & `akses_dokumen` untuk pesanan non-warisan yang sudah ada.
   - Fungsi `public.lacak_pesanan_v2(p_token text)` (hanya `service_role`) mengembalikan status, jadwal, cara terima, item, total, dan `token_nota` hanya jika `nota_sah_v2` bernilai `true` — tanpa membocorkan alamat pribadi, bukti, rekening, jejak, atau ID internal.
2. **Halaman pelacakan & PDF:**
   - [app/lacak/[token]/page.tsx](app/lacak/%5Btoken%5D/page.tsx): halaman pelacakan publik `GET /lacak/[token]` dengan tautan nota & PDF jika nota masih sah.
   - [lib/pdf.ts](lib/pdf.ts) & [app/nota/[token]/pdf/route.ts](app/nota/%5Btoken%5D/pdf/route.ts): pembuat PDF 1.4 on-demand (`Content-Type: application/pdf`), dibatasi `pakai_kuota` (`429 kuota_habis`), menampilkan status refund terbaru tanpa mengubah total asli.
   - [next.config.ts](next.config.ts): header `Cache-Control: private, no-store` dan `Referrer-Policy: no-referrer` untuk `/nota/:path*` dan `/lacak/:path*`.
   - [app/nota/[token]/aksi-nota.tsx](app/nota/%5Btoken%5D/aksi-nota.tsx) & [app/dashboard/pesanan/[id]/detail-pesanan.tsx](app/dashboard/pesanan/%5Bid%5D/detail-pesanan.tsx): tombol **Unduh PDF** di nota digital dan **Terbitkan ulang nota** (`terbit_ulang: true`) di dashboard penjual.
3. **Tes & audit:** [lib/db/pelacakan-nota.test.ts](lib/db/pelacakan-nota.test.ts) dan [supabase/audit-pelacakan-nota-fase-5-6.sql](supabase/audit-pelacakan-nota-fase-5-6.sql).
