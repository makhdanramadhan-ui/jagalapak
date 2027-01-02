# Laporan Phase 6.1 — Pengambilalihan percakapan oleh penjual

Branch: `backend/fase-6-1` (dari `origin/main` `97d0799`).

## Perubahan utama

1. **Migrasi aditif [20270124000000_pengambilalihan_percakapan.sql](supabase/migrations/20270124000000_pengambilalihan_percakapan.sql):**
   - Menambah `pelanggan.pesan_terakhir_pada` (backfill + trigger `catat_pesan_terakhir` pada `public.pesan`) dan index `pelanggan_percakapan_urut` agar pengurutan dilakukan di PostgreSQL sebelum `limit`.
   - `catat_perlu_dibalas_v3`: menyetel `mode_percakapan = 'menunggu_penjual'`, `manual_sampai = null`, serta membuka/memperbarui notifikasi `percakapan`.
   - `tutup_percakapan_v3`: menyetel `mode_percakapan = 'manual'`, `balasan_penjual_pada = clock_timestamp()`, dan `manual_sampai` 30 menit (2 menit untuk kanal `uji`), diperpanjang pada setiap balasan penjual dan hanya dipanggil setelah `kirimPesan` berhasil.
   - `boleh_balas_ai_v3`: memeriksa mode secara atomik sesaat sebelum mengirim balasan AI (mengembalikan `false` bila `menunggu_penjual` atau `manual` belum kedaluwarsa, dan mengembalikan ke `'ai'` bila waktu manual sudah lewat).
2. **Agen, pengiriman, DTO, dan UI:**
   - [lib/agen/agen-toko.ts](lib/agen/agen-toko.ts): memeriksa `aiDibungkam` (`perlu_dibalas`, `menunggu_penjual`, `manual` aktif).
   - [lib/pesan-masuk.ts](lib/pesan-masuk.ts): memeriksa `boleh_balas_ai_v3` di `sampaikan(..., true)` sebelum mengirim balasan AI yang sudah selesai diproses, serta menjaga `catatPesanMasuk` agar tidak mengirim balasan otomatis saat mode manual/menunggu penjual.
   - [lib/db/percakapan.ts](lib/db/percakapan.ts) & [lib/tipe.ts](lib/tipe.ts): kolom eksplisit, urutan DB sebelum limit, dan `mode_percakapan` + `manual_sampai` pada DTO `Percakapan`.
   - [app/dashboard/chat/page.tsx](app/dashboard/chat/page.tsx): menampilkan lencana mode percakapan dan batas waktu manual WIB.
3. **Pengujian:** [lib/db/pengambilalihan-percakapan.test.ts](lib/db/pengambilalihan-percakapan.test.ts), [scripts/fase-6.1/uji.mjs](scripts/fase-6.1/uji.mjs), dan penambahan ke [.github/workflows/ci.yml](.github/workflows/ci.yml).
