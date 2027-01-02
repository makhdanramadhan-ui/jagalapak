# Laporan Akhir Phase 5 — Kuelola

Phase 5 (subfase 5.1–5.7) melengkapi siklus pesanan, pembayaran di muka, pemeriksaan bukti, sengketa, pengembalian dana, pelacakan publik, dan nota PDF sesuai [kontrak backend v2](kontrak-backend-v2.md) dan [skema perintah penjual](kontrak/perintah-pesanan.schema.json).

## Matriks 13 tindakan penjual

Semua route berada di bawah `POST /api/pesanan/[id]/...`, dilindungi `untukPenjual` (validasi Origin + `ambilTokoSaya()`), `kunciIdempotensi` (`Idempotency-Key` UUID wajib), validasi Zod `.strict()`, dan RPC PostgreSQL `service_role`.

| # | Tindakan | Route API | Layanan (`lib/db/pesanan.ts`) | RPC PostgreSQL | Tombol UI (`detail-pesanan.tsx`) |
| --- | --- | --- | --- | --- | --- |
| 1 | `setujui` | `setujui/route.ts` | `setujuiPesanan` | `setujui_pesanan_v2` | Terima pesanan |
| 2 | `tolak` | `tolak/route.ts` | `tolakPesanan` | `putuskan_pesanan_v2` | Tolak pesanan |
| 3 | `kirim-instruksi` | `kirim-instruksi/route.ts` | `kirimUlangInstruksi` | `catat_instruksi_v2` | Kirim ulang instruksi bayar |
| 4 | `kaitkan-bukti` | `kaitkan-bukti/route.ts` | `kaitkanBukti` | `kaitkan_bukti_v2` | Kaitkan / Bukan pesanan ini |
| 5 | `periksa-bukti` | `periksa-bukti/route.ts` | `periksaBukti` | `periksa_bukti_v2` | Terima bukti / Tolak bukti |
| 6 | `siap` | `siap/route.ts` | `siapkanPesanan` | `putuskan_pesanan_v2` | Siap diambil / Siap dikirim |
| 7 | `sengketa` | `sengketa/route.ts` | `putuskanSengketa` | `sengketa_dana_v2` | Buka / Tutup sengketa dana |
| 8 | `selesai` | `selesai/route.ts` | `selesaikanPesanan` | `putuskan_pesanan_v2` | Sudah diambil / Sudah diantar |
| 9 | `pembatalan` | `pembatalan/route.ts` | `putuskanPembatalan` | `putuskan_pembatalan_v2` | Keputusan pembatalan pelanggan |
| 10 | `refund` | `refund/route.ts` | `ajukanRefund` | `catat_refund_v2` (`ajukan`) | Buat kewajiban refund |
| 11 | `refund/[refundId]/bukti` | `refund/[refundId]/bukti/route.ts` | `catatBuktiRefund` | `catat_refund_v2` (`catat`) | Catat bukti transfer refund |
| 12 | `refund/[refundId]/batal` | `refund/[refundId]/batal/route.ts` | `batalkanRefund` | `catat_refund_v2` (`batal`) | Batalkan kewajiban refund |
| 13 | `kirim-nota` | `kirim-nota/route.ts` | `kirimUlangNota` | `antre_nota_v2` | Kirim ulang / Terbitkan ulang nota |

Tambahan kompatibel yang dipertahankan: `tangani-kiriman/route.ts` (`tangani_kiriman_v2`) dan `GET /api/pesanan/[id]/nota`.

## Keselarasan kontrak dan kanal

- **AI pembeli & asisten penjual:** revisi (`usul_revisi`, `jawab_revisi`), pembatalan (`batalkan_pesanan`), pesanan langsung (`ajukan_pesanan_langsung_v2`), dan konteks antar-turn (`revisiTerbuka`) terhubung tanpa memberi AI wewenang menyetujui pesanan, mengesahkan uang masuk, mencatat transfer refund, atau menghapus toko.
- **Kanal:** Web, WhatsApp, Instagram (via Cron `/api/pemicu`), Telegram (`20270117` pemilihan toko berdasarkan interaksi terbaru), dan kanal `uji` (durasi 120 detik, terisolasi dari stok/slot/omzet/nota).
- **Dokumen publik:** `GET /lacak/[token]` membaca `lacak_pesanan_v2` tanpa membocorkan alamat pribadi, bukti, rekening, jejak, atau ID internal; `GET /nota/[token]` dan `GET /nota/[token]/pdf` mensyaratkan `nota_sah_v2`, menyertakan status refund terbaru tanpa mengubah total asli, dan memakai `Cache-Control: private, no-store` serta `Referrer-Policy: no-referrer`.

## Status kode, CI, dan produksi

- **Kode:** seluruh subfase 5.1–5.7 selesai ditulis dan diuji di lokal (`lint`, `typecheck`, `test`, `build`, `migrasi.mjs`, `perilaku.mjs`, `fase-4.1/uji.mjs`, `fase-5.7/uji.mjs`).
- **CI (`.github/workflows/ci.yml`):** mencakup `lint`, `typecheck`, `test`, `build`, `migrasi.mjs`, `perilaku.mjs`, `fase-4.1/uji.mjs`, dan `fase-5.7/uji.mjs` (menggunakan PostgreSQL sementara dan layanan tiruan).
- **Produksi Supabase (`jaga-lapak`):**
  - `20270117`–`20270120`: sudah diterapkan dan diaudit sebelumnya.
  - `20270121000000_refund_dan_omzet.sql` dan `20270122000000_pelacakan_dan_nota.sql`: **pastikan sudah dijalankan berurutan** di SQL Editor Supabase produksi dan diverifikasi dengan `audit-refund-fase-5-5.sql` serta `audit-pelacakan-nota-fase-5-6.sql`.

## Risiko dan tindak lanjut

- Belum ada *outbox* transaksional khusus untuk pesan balasan chat non-antrean (antrean pengiriman hanya untuk `kirim_instruksi` dan `kirim_nota`).
- Klien chat web belum menyimpan kunci idempotensi di penyimpanan lokal peramban untuk retry manual setelah refresh penuh.
