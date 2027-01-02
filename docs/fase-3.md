# Phase 3 — Autentikasi dan Keamanan Kuelola

Branch `backend/fase-3` dibuat dari `7c071b8`. Perbaikan build `275cee1` menjadikan halaman `/mulai` dinamis. Rekonsiliasi dengan `main` di `495bbc8` mempertahankan perubahan beranda, warna, Telegram, dialog keluar, pengelolaan produk dan verifikasi penghapusan akun. Verifikasi integrasi untuk perubahan terakhir masih terbuka.

## Rekonsiliasi PR 47

- Callback Google menjaga tujuan internal dan penanda login baru. Verifikasi penghapusan toko hanya berlaku bila akun sebelum dan sesudah pertukaran kode sama. Tanda verifikasi memerlukan kunci server.
- Saat menghapus toko, aplikasi meminta transaksi database sebelum mencabut sesi perangkat. Jika RPC tidak tersedia, permintaan berhenti tanpa menghapus tabel satu per satu.
- Migrasi tambahan `20270114000000_hapus_toko_v2.sql` mengikuti migrasi 13. Penghapusan ditolak selama ada pesanan aktif atau refund `menunggu_bukti`. Pembersihan item dalam transaksi menggunakan izin per pesanan dari skema v2.
- Periksa riwayat migrasi aktual sebelum rilis, terutama versi 09 dan 10 bila versi 11–13 sudah ada. Tidak ada migrasi cloud dalam pekerjaan ini.

## Perubahan

- Login dan pendaftaran memakai sesi server, validasi input ketat, pemulihan sesi, dan callback Google internal. `proxy.ts` serta `lib/db/respons.ts` memeriksa Origin, kuota, foto, dan membedakan sesi web dari kanal uji.
- `GET/PATCH /api/toko-saya`, `POST /api/toko-saya/buka`, logo, dan QRIS kini mengembalikan DTO `TokoPenjual` tanpa `pemilik_id`, `wa_phone_number_id`, `nomor_whatsapp`, dan `ig_account_id`; `instagram_terhubung` diturunkan di server. Detail pesanan kini hanya mengembalikan pelanggan `{id,nama,kanal}` dan pesan `{id,arah,isi,dibuat_pada,foto_url}`. `token_nota` dihapus dari seluruh DTO pesanan.
- Tombol "Lihat nota" penjual memakai route server `GET /api/pesanan/[id]/nota` yang memeriksa sesi pemilik toko, status `selesai`, lalu redirect ke `/nota/{token}` tanpa mengirim token ke klien lebih dulu.
- Preferensi push per kategori (`pesanan, percakapan, pembayaran, refund`) divalidasi ketat, digabung saat PATCH parsial, disimpan di `toko.preferensi_push`, dan dipakai filter pengiriman push. Perangkat dan riwayat tetap mengikuti aturan migrasi 09.
- Migrasi `20270110000000_notifikasi_percakapan.sql` menambah RPC service-role `catat_perlu_dibalas_v3` dan `tutup_percakapan_v3`: riwayat percakapan tetap dibuat walau push dimatikan, dan menandai dibaca tidak menutup tindakan bisnis.
- `lib/klien/notifikasi.ts`, `app/dashboard/perangkat.tsx`, `public/sw.js`, dan halaman riwayat notifikasi menangani aktivasi, logout perangkat, pemulihan, dan pengalihan push generik. Klien tidak lagi memakai `pemilik_id` dari API untuk mendeteksi pergantian akun; deteksi memakai ID pengguna sesi awal di browser.

## Pemeriksaan yang benar-benar dijalankan

| Pemeriksaan | Hasil |
| --- | --- |
| `npm.cmd run lint` | Lulus tanpa error/peringatan pada perubahan akhir, termasuk berkas yang ditulis ulang. |
| `npm.cmd run typecheck` | Lulus pada perubahan akhir (`next typegen && tsc --noEmit`). |
| `npm.cmd run test -- --maxWorkers=2` | 225/225 tes lulus dalam 25 berkas, dijalankan setelah perubahan `preferensi_push`, riwayat notifikasi, dan penghapusan `token_nota`/route nota; belum diulang setelah penyusutan DTO toko/pelanggan/pesan. |
| `node scripts/fase-2/migrasi.mjs` | 5/5 jalur lulus, termasuk migrasi 09 dan 10. |
| `node scripts/fase-2/perilaku.mjs` | 14/14 kelompok lulus. |
| `node scripts/fase-1/stack.mjs transaksi` | 3/3 skenario lulus setelah perbaikan data toko A dan penambahan uji preferensi/riwayat. Mencakup RLS lintas toko, sesi web/uji, perangkat, URL bukti privat, dan penolakan unduhan akun lain. |
| Percobaan integrasi terakhir | Dihentikan setelah melewati batas 5 menit tanpa keluarnya hasil Vitest (hanya header `RUN`). Kontainer dan folder sementara sudah dibersihkan. Tidak diulang atas keputusan pengguna. |
| `npm.cmd run build` | Lulus dengan `NEXT_FONT_GOOGLE_MOCKED_RESPONSES=scripts/fase-1/font.cjs`. |
| `git diff --check` | Tidak ada galat spasi; Git hanya melaporkan peringatan konversi LF/CRLF. |

Percobaan integrasi yang macet terjadi setelah perubahan terakhir pada `token_nota`, route nota, dan adaptasi `scripts/fase-2/cron.integrasi.ts`. Jadi hasil integrasi 3/3 di atas berlaku untuk keadaan sebelum perubahan tersebut; perubahan terakhir baru diverifikasi lewat typecheck, lint, dan build.

## Keterbatasan

- Pengiriman push dan login Google masih diuji dengan tiruan; belum ada bukti pengiriman ke browser/perangkat nyata atau login Google produksi.
- Uji integrasi terakhir tidak selesai karena timeout. Ini bukan kegagalan tes yang teramati, tetapi jalur integrasi terbaru belum terverifikasi ulang.
- Belum ada verifikasi production, backup production, migrasi cloud, atau deploy. Migrasi 09 dan 10 baru diuji di lingkungan sementara.
- DTO `pembayaran` dan beberapa koleksi detail lain (`kasus`, `refund`, `reservasi`, `revisi`, `jejak`) masih memuat beberapa kolom internal yang tidak sensitif; penyusutan lebih lanjut belum dilakukan karena di luar cakupan perbaikan terakhir.
- `pesan` di detail kini memakai kolom eksplisit; jika ada fitur yang membutuhkan metadata kanal selain `foto_url`, perlu endpoint terpisah.

## Cara mengulang

Gunakan Node 24 dan lingkungan lokal terisolasi. Perintah pemeriksaan tercantum di tabel di atas. Untuk build lokal, ikuti [petunjuk font di laporan Phase 2.1](fase-2.1.md#cara-mengulang-pemeriksaan). Pengujian integrasi terakhir yang melewati batas waktu tidak diulang. Laporan ini tidak mencakup perubahan OAuth, pengiriman push nyata atau deployment.
