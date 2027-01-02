# Phase 6.3 — Notifikasi yang bisa ditindaklanjuti

## Ringkasan perubahan
1. **Migrasi `20270126000000_notifikasi_tindakan_dan_pengingat.sql`:**
   - Memperbarui `private.buat_notifikasi` agar notifikasi tindakan (`perlu_tindakan = true`) menjadwalkan `pengingat_berikutnya` 3 jam dari waktu pembuatan, sedangkan notifikasi informasi (`perlu_tindakan = false`) menjadwalkan `kedaluwarsa_pada` 7 hari sejak dibuat.
   - Menambahkan trigger `sinkron_selesai_notifikasi` saat `selesai_pada` diisi untuk menghentikan pengingat (`pengingat_berikutnya = null`) dan menjadwalkan retensi 7 hari sejak selesai.
   - Menambahkan trigger `tutup_notifikasi_pesanan` pada `public.pesanan` agar transisi status yang sah menutup penanda tindakan pesanan terkait.
   - Menambahkan RPC `public.proses_pengingat_notifikasi_v3(p_sekarang)` (`service_role` only) untuk menghapus riwayat kedaluwarsa 7 hari (tanpa pernah menghapus tindakan yang masih terbuka) dan mengklaim pengingat jatuh tempo tiap 3 jam (maksimal 2 kali).
2. **Pekerjaan berkala & Push (`lib/notifikasi.ts`, `app/api/pemicu/route.ts`):**
   - Menambahkan `prosesPengingatNotifikasi()` yang memanggil `proses_pengingat_notifikasi_v3` dan menghormati `preferensi_push` per kategori (`pesanan`, `pembayaran`, `percakapan`).
   - Memasukkan `prosesPengingatNotifikasi()` ke daftar tugas `/api/pemicu`.
3. **Ringkasan Dashboard & Riwayat (`app/api/notifikasi/route.ts`, `app/dashboard/ringkasan-notifikasi.tsx`, `app/dashboard/layout.tsx`, `app/dashboard/notifikasi/page.tsx`):**
   - `GET /api/notifikasi` mempertahankan filter dan kursor 30 baris serta menambahkan `ringkasan` (`perlu_tindakan`, `belum_dibaca`).
   - Dashboard menampilkan satu ringkasan notifikasi dengan tautan menuju `/dashboard/notifikasi`, serta menautkan setiap item tindakan ke pesanan, bukti (`#bukti`), refund (`#refund`), atau percakapan terkait.
