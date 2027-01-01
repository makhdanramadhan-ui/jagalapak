# Phase 4 — API toko, produk dan katalog

Branch `backend/fase-4` mengikuti hasil merge PR #47 di `main` (`cb74bba`). Isi file hasil merge sama dengan revisi Phase 3 `e3f4275`. Kontrak API ada di [kontrak backend v2](kontrak-backend-v2.md).

## Perubahan

- Harga per satuan dari pekerjaan rekan dipakai pada formulir, katalog, pesanan, alat agen dan contoh data. Batas satuan 20 karakter.
- Dashboard mempertahankan kontrol aktif dan nonaktif. Hapus permanen memerlukan permintaan eksplisit dan produk tanpa riwayat pesanan atau reservasi.
- Produk penjual menampilkan stok fisik, ditahan dan tersedia. Katalog hanya meminta kolom publik untuk produk aktif, mengurangi reservasi dari stok dan mengurutkan berdasarkan urutan lalu nama.
- Profil penjual memuat kemajuan persiapan dan tetap mendukung warna khusus serta preferensi notifikasi per kategori. Logo dan sampul merujuk ke penyimpanan toko yang bersangkutan.
- Jadwal terstruktur dan teks jam buka dipakai bersama oleh formulir dan pendamping. Katalog menampilkan pilihan ambil atau antar, ongkir dan wilayah yang relevan.

## Pemeriksaan lokal

- TypeScript dan lint lulus. Sebanyak 253 tes unit dalam 30 berkas lulus, termasuk 5 tes tambahan untuk kontrak Phase 4.
- Kelima jalur migrasi PostgreSQL sementara menghasilkan skema yang setara. Seluruh 14 kelompok uji perilaku RPC lulus.
- Build Next.js lulus dengan respons font lokal dari `scripts/fase-1/font.cjs`.
- Uji integrasi Docker tidak diulang sesuai permintaan. Tidak ada pengujian model nyata atau perubahan database cloud.

## Sebelum rilis

Pastikan riwayat migrasi target sesuai hingga `20270114000000_hapus_toko_v2.sql`. Verifikasi kolom `produk.satuan` dan migrasi `20270115000000_satuan_produk.sql` sebelum mengaktifkan Phase 4. Nomor migrasi satuan lokal dipindahkan dari 07 ke 15 agar menyusul perubahan Phase 3 dan main. Jika kolom telah dibuat manual, periksa juga nilai bawaan, batas panjang dan aturan NOT NULL karena ADD COLUMN IF NOT EXISTS melewati kolom yang sudah ada.
