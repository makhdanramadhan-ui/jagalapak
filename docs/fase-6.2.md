# Phase 6.2 — Pengiriman chat dan percobaan ulang

## Ringkasan perubahan
1. **Migrasi `20270125000000_pengiriman_chat_dan_antrean.sql`:**
   - Menambahkan RPC `public.simpan_pesan_web_v3` (`service_role` only) berbasis `private.klaim_operasi` per `(toko_id, 'pelanggan:' || pelanggan_id, 'pesan_web', kunci)`. Kunci dan isi sama mengembalikan identitas pesan lama (`baru: false`); kunci sama dengan isi berbeda melempar `409 kunci_berbeda`; lintas sesi/toko tidak saling membaca.
   - Menambahkan RPC `public.kirim_balasan_v3` (`service_role` only) untuk mencatat `tutup_percakapan_v3` dan niat balasan penjual ke `private.pekerjaan` (`jenis = 'kirim_balasan'`) dalam satu transaksi atomik.
   - Memperluas `public.klaim_kiriman_v2` dan `public.hasil_kiriman_v2` untuk memproses `kirim_balasan`, mencegah pengiriman ulang buta saat sewa habis atau hasil `tak_pasti`, serta membuat notifikasi `kirim_balasan_periksa` / `kirim_balasan_tak_pasti`.
2. **Route & Antrean (`lib/db/publik.ts`, `lib/db/percakapan.ts`, `lib/kiriman.ts`, `app/api/toko/[slug]/chat/route.ts`, `app/api/toko/[slug]/chat/foto/route.ts`, `app/api/percakapan/[pelangganId]/balas/route.ts`):**
   - Route chat teks dan foto menghitung hash SHA-256 isi/berkas dan memanggil `simpanPesanWeb`.
   - Route balas penjual mewajibkan `Idempotency-Key` dan mengantrekan via `kirim_balasan_v3` lalu memanggil `prosesKiriman()`.
3. **Klien & Penyimpanan Tertunda (`lib/klien/tertunda.ts`, `lib/klien/foto.ts`, `app/toko/[slug]/chat/page.tsx`, `app/toko/[slug]/chat/obrolan-pembeli.tsx`, `app/dashboard/chat/page.tsx`):**
   - `kirimFotoChat` kini mengirim header `Idempotency-Key`.
   - Kunci tertunda disimpan hanya sebagai `{ kunci, sidik, dibuatPada }` di `localStorage` terpisah per toko dan sesi, tanpa isi chat/token/foto, serta dihapus saat hasil pasti, pergantian sesi/akun, atau kedaluwarsa 15 menit.
