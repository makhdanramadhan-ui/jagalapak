# Phase 6.4 — Tanggal tutup dan jadwal

## Ringkasan perubahan
1. **Migrasi `20270127000000_tanggal_tutup_dan_jadwal.sql`:**
   - Menambahkan RPC `public.simpan_tanggal_tutup_v3` (`service_role` only) yang mengunci baris `toko` (`for update`) untuk serialisasi terhadap pesanan masuk bersamaan, menyimpan `tanggal_tutup`, serta mengembalikan `pesanan_terdampak` (non-`uji`, status aktif) beserta tautan `/dashboard/pesanan/<id>` tanpa membatalkan/mengubah pesanan lama.
   - Memperbarui `private.cek_tanggal(uuid, date, boolean)` agar memakai WIB (`Asia/Jakarta`) secara konsisten dan turut menolak hari tutup mingguan (`hari_buka`).
2. **Backend & Alat Asisten (`lib/tipe.ts`, `lib/db/toko.ts`, `lib/agen/alat-asisten.ts`):**
   - `simpanTanggalTutup` memanggil `simpan_tanggal_tutup_v3` dan mempertahankan seluruh properti `TanggalTutup` sambil menyertakan `pesanan_terdampak`.
   - `alat-asisten.ts` melaporkan seluruh pesanan aktif terdampak beserta tautannya saat menutup tanggal.
3. **Dashboard Jadwal & Toko (`app/dashboard/jadwal/page.tsx`, `app/dashboard/toko/daftar-isian.tsx`):**
   - Menampilkan ringkasan & tautan `pesanan_terdampak` saat penjual menandai tanggal libur serta menyegarkan jadwal kalender.
