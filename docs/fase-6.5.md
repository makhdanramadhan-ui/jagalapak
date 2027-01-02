# Phase 6.5 — Ringkasan penjualan dan riwayat pembayaran

## Ringkasan perubahan
1. **Rentang WIB & Halaman Stabil (`lib/db/penjualan.ts`):**
   - Mengganti batas akhir `.lte(..., '23:59:59.999+07:00')` menjadi `< (sampai + 1 hari)T00:00:00+07:00` memakai `tambahHari(sampai, 1)` sehingga mutasi pada pecahan mikrodetik seperti `23:59:59.999500 WIB` tetap tercakup.
   - Mengurutkan paginasi `mutasi_penjualan` secara stabil dengan `.order("terjadi_pada").order("id")` untuk > 1.000 baris.
   - Memastikan penjualan hanya dihitung dari pesanan `selesai`, `lunas`, non-`uji`, serta hanya menghitung mutasi `refund` bila `pesanan_id` memiliki mutasi `penjualan` asal (tanpa mengirim bukti atau data pribadi ke ringkasan).
2. **Dashboard Penjualan (`app/dashboard/penjualan/page.tsx`):**
   - Tetap menampilkan ringkasan & grafik ketika `total_penjualan !== 0` (termasuk nilai bersih negatif pada periode yang hanya berisi refund), dan tidak merender `KueTerlaris` saat `terlaris.length === 0`.
