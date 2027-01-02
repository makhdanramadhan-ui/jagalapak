# Laporan Phase 5.5 — Refund dan omzet

Branch: `backend/fase-5-5` (dari `origin/main` `1810054`).

## Perubahan utama

1. **Migrasi aditif [20270121000000_refund_dan_omzet.sql](supabase/migrations/20270121000000_refund_dan_omzet.sql):**
   - Memperluas `public.catat_refund_v2` dengan `p_dana_diterima integer default null` pada aksi `ajukan` (menyimpan `dana_diterima` bila sebelumnya `null`, tetap menegakkan batas `v_dana` dan `v_p.total`), dan menutup `notifikasi` (`refund_diajukan:<refund_id>`) saat aksi `catat` atau `batal` dijalankan.
2. **3 Endpoint API baru** di `app/api/pesanan/[id]/`:
   - `refund/route.ts` (`POST`, `{ versi, nominal, alasan, dana_diterima }`)
   - `refund/[refundId]/bukti/route.ts` (`POST`, multipart `versi`, `transfer_pada` tidak di masa depan, `foto` diunggah ke bucket privat `bukti`)
   - `refund/[refundId]/batal/route.ts` (`POST`, `{ versi, alasan }`)
3. **Layanan, Dashboard & Nota:**
   - [lib/db/pesanan.ts](lib/db/pesanan.ts): `ajukanRefund`, `catatBuktiRefund`, `batalkanRefund`.
   - [lib/db/bukti.ts](lib/db/bukti.ts): `simpanBuktiPrivat` untuk mengunggah bukti refund ke bucket `bukti`.
   - [lib/klien/api.ts](lib/klien/api.ts): `kirim()` kini mendukung `FormData` multipart.
   - [detail-pesanan.tsx](app/dashboard/pesanan/%5Bid%5D/detail-pesanan.tsx): komponen `RefundPenjual` untuk mengajukan refund, mengunggah bukti transfer, atau membatalkan kewajiban tertunda.
   - [lib/db/publik.ts](lib/db/publik.ts) & [app/nota/[token]/page.tsx](app/nota/%5Btoken%5D/page.tsx): menampilkan status refund terbaru pada nota digital tanpa mengubah total asli.
4. **Tes & audit:** [lib/db/refund.test.ts](lib/db/refund.test.ts) dan [supabase/audit-refund-fase-5-5.sql](supabase/audit-refund-fase-5-5.sql).

## Status penerapan

- **Belum diterapkan ke production:** jalankan `20270121000000_refund_dan_omzet.sql` di SQL Editor Supabase production sebelum merge PR ke `main`.
