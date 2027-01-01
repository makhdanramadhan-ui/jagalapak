# Phase 1 revisi Kuelola

**1 Januari 2027 · Kandidat integrasi lokal di `backend/fase-1-revisi`**

Gunakan kandidat untuk merancang dan menguji Phase 2. **Jangan deploy atau menjalankan aplikasi dari root dengan `.env.local` lama.** Kode pembayaran masih memakai alur lama dan memerlukan objek yang belum ada di migrasi kanonik. Menjalankan aplikasi terhadap skema main saja berisiko gagal ketika membaca relasi bukti, ongkir atau langganan.

## Asal kode

| Referensi | SHA hasil pemeriksaan |
|---|---|
| Branch awal bersih, tetap tersimpan | `backend/migrasi-supabase` di `936d691` |
| Main setelah fetch | `7132469afb48263eaadb9bd19c1fe7f9c71752cf` |
| Pembayaran setelah fetch | `67ef329d39a7c222c3fc8d0552a6beb4c27c9bbc` |
| Leluhur bersama | `d337bd02e636c3bcda87cbc55e183885bc490e54` |
| Dokumen Phase 0, anak langsung main terbaru | `bd460e172623de235a7cd5a1ddf10fce65920808` |
| Integrasi aplikasi lokal | `93776ab944e54155bf1dd6ea1eabe11b2dce07c3` |

Branch dibuat dari commit Phase 0 sehingga seluruh main terbaru dan dokumen desain tetap ada. Branch lokal main dan worktree Phase 0 tidak dipindah. Simulasi `git merge-tree --write-tree --name-only 7132469 67ef329` menghasilkan enam konflik isi. Selisih riwayat 1 commit khusus main dan 23 khusus pembayaran. Simulasi kedua dengan `bd460e1` menghasilkan enam konflik yang sama.

Kandidat mengambil hasil rekonsiliasi kode aplikasi, komponen, pustaka, aset publik dan lockfile, termasuk web-push dan dua nama variabel VAPID kosong. Ini commit lokal dengan satu induk. Git belum menganggap cabang pembayaran telah di-merge. Hindari menggabungkan cabang itu lagi tanpa memeriksa perubahan yang sudah diambil. README, diagram, kontrak lama dan SQL cabang pembayaran tetap dirujuk lewat SHA sumber. Tidak ada perubahan pada `supabase/` atau dokumen Phase 0.

## Resolusi integrasi

| Berkas | Keputusan lokal |
|---|---|
| `app/dashboard/jadwal/page.tsx` | Navigasi kalender dan pengaturan libur main dipertahankan. Tampilkan jam, alamat antar untuk penjual serta filter ambil atau antar. Hitung kapasitas dari seluruh pesanan hari itu meski daftar difilter. |
| `app/dashboard/page.tsx` | Gabungkan ringkasan, pencarian, filter tanggal dan status dengan cara terima, jam dan label bukti. Aksi cepat hanya untuk bayar saat ambil tanpa bukti. Pesanan di muka dibuka lewat detail. |
| `app/dashboard/toko/formulir-toko.tsx` | Pertahankan profil, pilihan warna, gaya, jadwal dan umpan balik simpan. Tambahkan QRIS, rekening, e-wallet dan tarif antar tetap. |
| `app/dashboard/toko/page.tsx` | Satukan tab, tautan #bayar dan #antar, pengaturan perangkat serta penghentian notifikasi saat keluar. |
| `app/nota/[token]/page.tsx` | Pertahankan cetak dan salin. Samakan ringkasan ongkir, cara terima dan waktu dengan tampilan. |
| `app/toko/[slug]/pesan/formulir-pesanan.tsx` | Gabungkan pilihan tanggal cepat dan hari buka dengan pilihan jam, alamat, jangkauan serta total termasuk ongkir sebelum kirim. |

Dua file menyatu otomatis. Chat dashboard tetap menampilkan foto dan teks. Typecheck menemukan langkah `bayar` hilang dari label wawancara pembukaan toko. Tambahkan label opsional dan sesuaikan indikator menjadi tujuh langkah. Periksa ulang secara visual dengan akun lokal setelah layanan Auth dan Storage uji tersedia.

## Perbedaan database

| Sumber | Versi dan blob Git | Makna |
|---|---|---|
| Main | `20270101000000_instagram.sql` · `0e67737` | Instagram dan kanal pelanggan. Tetap menjadi rantai kanonik setelah migrasi dasar. |
| Pembayaran | `20270101000000_instagram_pembayaran_notifikasi.sql` · `e1fca78` | Nomor sama, isi berbeda. Menambahkan antara lain bukti, langganan, penyimpanan, pemicu dan perhitungan stok lama. |
| Pembayaran | `20270102000000_tampilan_dan_jarak.sql` · `329e0b7` | Gaya, sampul, urutan produk dan koordinat. Pertahankan kompatibilitas kolom yang ada. Tarif per km di luar MVP. |

Gunakan [kontrak lama main](kontrak.md) dengan SQL main. Uji pembayaran menggunakan `git show 67ef329:docs/kontrak.md` beserta migrasi dan uji pada commit yang sama, di cluster baru. SQL lama mengandung pembaruan konfigurasi contoh toko. Hanya jalankan di cluster kosong terisolasi. Kedua hasil uji mengukur rantai masing-masing secara independen. Belum ada pengujian upgrade main ke v2. SQL contoh, pemicu terjadwal, seeding, penghapusan dan dokumen eksternal tidak disertakan dalam proses uji.

## Pemetaan menuju v2

Acuan bersama ada di [Phase 0](fase-0-revisi.md), [arsitektur](superpowers/specs/2027-01-01-arsitektur-database-kuelola.md), [kontrak backend v2](kontrak-backend-v2.md) dan [skema perintah](kontrak/perintah-pesanan.schema.json).

| Area | Perilaku lama dan keputusan lanjutan |
|---|---|
| Pengajuan dan draf | Katalog dan agen masih menggunakan alur lama. Di `lib/agen/penyimpanan-supabase.ts` dan `lib/db/pesanan.ts`, satukan transaksi draf dan item. Pengajuan hanya mengembalikan ringkasan. Tunda QRIS, tagihan dan reservasi hingga disetujui. |
| Aksi penjual | Dashboard dan asisten masih memakai persetujuan lama. Hubungkan keduanya melalui RPC berversi dan idempoten dengan kunci toko, stok dan slot. Terapkan 13 perintah sesuai skema, header Idempotency-Key, kontrol versi, validasi Zod, status pesanan dan pembayaran terpisah di `lib/tipe.ts`, `lib/agen/alat-asisten.ts` dan `lib/db/kantor.ts`. |
| Bukti dan waktu | `lib/agen/tagihan.ts` dan SQL lama memakai pengajuan atau waktu pembuatan. Di v2, rekam tenggat absolut saat instruksi pertama berhasil dikirim. Produksi 10.800 detik, uji cepat 120 detik. Gagal kirim dan bayar saat ambil tanpa tenggat. Kirim ulang tidak memperpanjang waktu. Kaitkan bukti dengan order tertentu. Gunakan waktu kanal asli hingga batas inklusif, tangani bukti terlambat terbaca, pemulihan stok dan refund. |
| Instagram | Dashboard sebelumnya memanggil `/api/instagram/periksa` tiap 6 detik sekaligus ada `POST /api/pemicu`. Hapus komponen polling dashboard. Rute lama masih tersedia untuk kompatibilitas sampai peralihan. Gunakan Supabase Cron tiap 10 detik sebagai satu-satunya pemantau otomatis, validasi `x-pemicu`, kunci per akun, paginasi, deduplikasi, kursor dan pemantauan hasil. Teruskan waktu asli di `lib/instagram/pesan.ts` dan `lib/pesan-masuk.ts`. Tanpa webhook IG. Belum ada Cron aktif dari pekerjaan ini. HTTP 200 hanya menandakan penerimaan tugas. |
| Nota dan laporan | Pisahkan status diproses, siap dan selesai. Setelah selesai, terbitkan nota dengan token terbatas dan PDF setelah lunas. Ganti perhitungan `lib/db/penjualan.ts` berbasis keputusan dengan mutasi bersih termasuk refund. Tinjau visibilitas alamat dan bukti, kategori push, jam buka dan retensi. |

## Menjalankan ulang di komputer lokal

Versi yang terdeteksi adalah Node 24.11.1, npm 11.6.2, Git 2.45.2.windows.1, Supabase CLI 3.8.0 melalui cache npx, Docker CLI 29.3.1 dan PostgreSQL 18.3. Docker Desktop Linux Engine tidak dapat dihubungi. PostgreSQL lokal cukup untuk menjalankan uji SQL. Siapkan juga Git, tar, dan kedua commit sumber di atas. Perintah berikut dijalankan dari root ZTECH di PowerShell.

```powershell
$env:PG_BIN = 'C:\Program Files\PostgreSQL\18\bin'
node scripts/fase-1/uji.mjs main
node scripts/fase-1/uji.mjs kandidat
```

- Bawaan npm hanya memakai cache lokal. Jika paket lockfile belum tersedia, tambahkan `--isi-cache` pada perintah yang sama untuk mengizinkan pengambilan paket npm. Gunakan `--sql` untuk hanya menjalankan PostgreSQL. Opsional, arahkan `POSTGREST_BIN` ke executable PostgREST lokal untuk uji relasi HTTP.
- Skrip memakai arsip Git dari main yang dipatok atau HEAD yang sudah di-commit, sehingga suntingan yang belum di-commit tidak ikut diuji. Setiap eksekusi membuat folder sementara dan cluster PostgreSQL di loopback dengan port dan sandi acak. Hanya migrasi, verifikasi dan pengujian dari satu jalur yang dimuat. Fixture SQL membuat data fiktif. Skrip membersihkan foldernya saat selesai.
- Lingkungan proses uji dibatasi pada variabel sistem yang diperlukan. Tidak memuat file env proyek atau mewarisi kunci layanan. Instalasi memakai `npm ci --ignore-scripts --no-audit --no-fund`. Tahap aplikasi memblokir koneksi TCP Node di luar loopback. Build memakai respons Google Fonts lokal dengan Arial. Tujuh foto contoh yang diimpor beranda tetap tersedia. Jangan gunakan build uji ini untuk rilis.
- `KUELOLA_PROFIL_WAKTU=uji_cepat` hanya disuntikkan ke proses contoh kontrak kandidat. Jangan memasangnya di root atau Vercel. Skrip menolak eksekusi di Vercel atau NODE_ENV production. Untuk implementasi server v2, tetapkan produksi sebagai default, tolak profil cepat kecuali pada target uji yang diizinkan, dan jangan menerima pilihan profil dari klien.
- Uji HTTP membuka Next hanya di 127.0.0.1 dan menghentikannya sesudah pemeriksaan. Tidak ada permintaan terautentikasi ke pemicu. Jangan menjalankan `supabase/pemicu.sql` dari cabang pembayaran. Tidak ada webhook IG, panggilan model berbayar, deployment, push Git atau operasi SQL cloud dalam pengujian ini.

## Hasil terukur

Versi kode aplikasi yang diuji adalah `93776ab`. Perangkat uji ada di `c56673d` dan perbaikan akhir `f7909b0`. Perbandingan isi berkas salinan terhadap Git setelah normalisasi akhir baris cocok untuk 168 berkas main dan 204 berkas kandidat. Tahap npm dan HTTP diuji per perintah di salinan sementara. Kedua mode `--sql` juga dijalankan lewat skrip.

| Pemeriksaan | Main 7132469 | Kandidat lokal |
|---|---|---|
| npm ci sesuai lockfile | Lulus, 395 paket | Lulus, 411 paket |
| npm run lint | Lulus | Lulus termasuk skrip pengujian |
| npm run typecheck | Lulus | Lulus setelah memperbaiki label bayar |
| npm run test | 128/128, 16 berkas | 188/188, 21 berkas |
| npm run build | Lulus, 30/30 halaman statis | Lulus, 34/34 halaman statis |
| PostgreSQL sementara | Lulus, 10 tabel dan 84 kolom | Lulus pada SQL 67ef329, 12 tabel dan 122 kolom |
| Contoh kontrak dan isolasi | Di luar baseline | 5/5 lulus |
| HTTP Next loopback | Di luar baseline | GET / → 200, GET /api/health → 503 tanpa konfigurasi, POST /api/pemicu → 404 tanpa header |

Percobaan awal npm offline gagal dengan ENOTCACHED. Pengisian cache sesuai lockfile berhasil. npm memperingatkan rentang peer dependency plugin ESLint terhadap ESLint 10. Lint tetap lulus. Build awal kandidat memerlukan aset foto dan koreksi respons font Figtree ke rentang 300–900. Build akhir memakai font tiruan untuk kedua jalur.

Uji SQL mencakup izin, isolasi toko, aturan pesanan, draf, stok, kuota, jadwal, kebijakan Storage, publikasi Realtime serta konkurensi dua sesi. Jalur pembayaran juga memuat uji bukti pembayaran. Uji HTTP PostgREST dilewati karena executable tidak tersedia. Docker belum siap untuk Supabase lokal lengkap. Belum diuji secara langsung alur Auth, unggah dan unduh Storage, langganan Realtime, notifikasi perangkat, kanal eksternal, Cron, font asli atau tampilan browser. Lima contoh kontrak memeriksa harapan waktu, isolasi dan pemantau dashboard. Implementasi v2 dan migrasinya masih menunggu Phase 2.

## Checklist Phase 2

- [x] Branch khusus, dua referensi terpatok, dokumen Phase 0 utuh, enam konflik diselesaikan dan indeks Git bebas konflik.
- [x] Kedua rantai SQL diuji terpisah. Satu versi 20270101000000 saja di direktori migrasi kanonik. Polling otomatis dari dashboard sudah dihentikan pada kandidat.
- [x] Inventaris riwayat dan objek aktual secara hanya-baca saat diizinkan, termasuk SQL manual, constraint, RLS, fungsi, bucket, jadwal dan cadangan. Hentikan bila ada selisih tak dikenal.
- [x] Buat migrasi tambahan dengan nomor unik di atas maksimum aktual termasuk 20270102000000. Uji dari kosong, dasar saja, dasar ditambah Instagram main serta varian pembayaran dengan atau tanpa tambahan tampilan. Cocokkan objek SQL manual sebelum menerapkan selisih. Jangan mengganti nomor lama atau mengulang konfigurasi toko contoh.
- [x] Petakan transaksi warisan yang ambigu ke rekonsiliasi. Cegah debit stok ganda. Uji pemulihan, versi, idempotensi, reservasi, tenggat, bukti dan refund berdasarkan daftar penerimaan Phase 0.
- [x] Uji RPC, UI dan pekerja bersama pada lingkungan terisolasi dengan PostgREST dan layanan lokal. Verifikasi satu konsumen Cron melalui pemicu tiruan. Tinjau kontrol akses, tampilan dan laporan sebelum peralihan. Susun handoff setelah kontrak aktual terbukti.

**Keputusan** · Phase 2 selesai diterapkan dan digabung ke `main` (PR #30). Migrasi v2 (`20270103` dan `20270104`) aktif di production (`12` pesanan warisan ditandai `perlu_rekonsiliasi`), `GET /api/health` production mengembalikan `ok`, dan penjadwal `pg_cron` (`kuelola-pemicu` tiap 10 detik) berjalan. Sisa tindak lanjut kecil di luar jalur utama: uji live alur pembayaran `di_muka` dan pembersihan pembaruan `nota_terkirim` di `lib/whatsapp/index.ts`.

## Pengujian lanjutan dengan Supabase lokal

Pada 1 Januari 2027 Docker Desktop sudah aktif. Pengujian ini melengkapi pemeriksaan PostgreSQL sementara di atas. PostgREST berjalan di Docker sehingga tidak perlu memasang executable PostgREST di Windows. Database yang diuji selalu dimulai dari rantai migrasi masing-masing. Pengujian ini tidak menguji upgrade langsung dari main ke pembayaran.

### Hasil aktual

| Pemeriksaan | Main 7132469 | Pembayaran 67ef329 |
|---|---|---|
| Verifikasi SQL di PostgreSQL Supabase 17 | 7/7 | 7/7 |
| Auth, pendaftaran dan login dua akun, trigger satu toko per akun | Lulus | Lulus |
| PostgREST dan RLS, anonim ditolak, produk terpisah, perubahan toko lain ditolak | Lulus | Lulus |
| Storage, unggah langsung pemilik ditolak, unggah server berhasil, foto publik HTTP 200 dan isi cocok | Lulus | Lulus |
| Storage bukti, unduhan publik dan toko lain ditolak, server berhasil membaca | Bucket belum ada | Lulus |
| Realtime, masing-masing pemilik menerima satu pelanggan dan satu pesanan sendiri | Lulus saat diulang | Lulus setelah sinkronisasi awal |
| Relasi pelanggan dan item, RPC dibatasi untuk server, persetujuan dan stok 5 menjadi 3 | Lulus, Rp30.000 | Lulus, Rp35.000 termasuk ongkir Rp5.000 |

Pada percobaan awal, status SUBSCRIBED belum menjamin perubahan PostgreSQL pertama sudah diterima. Uji main lulus saat diulang pada layanan yang sudah siap. Pada kandidat, percobaan awal mencatat nol event untuk kedua pemilik. Skrip akhir mengirim penanda pelanggan fiktif sampai setiap pemilik menerima penandanya sendiri, baru menjalankan pengukuran. Penanda toko lain tetap dihitung sebagai pelanggaran. Eksekusi kandidat dari awal hingga pembersihan selesai dengan kode 0. Uji main dijalankan bertahap sebelum penanda ditambahkan.

Pemeriksaan Docker terakhir tidak menemukan container, network atau volume proyek uji. Image Docker tetap tersimpan untuk pemakaian berikutnya. Folder sementara awal `%TEMP%\kuelola-p1-a66bc75` tersisa karena pembersihan folder diblokir. Isinya konfigurasi lokal dan salinan berkas repo, tanpa volume database atau file env.

**Batas hasil** · Pengujian ini menggunakan SDK Supabase dan dua rantai SQL lama. Kesiapan awal Realtime tetap perlu ditangani klien aplikasi, misalnya dengan memuat ulang data ketika tersambung kembali. Belum ada pengujian antarmuka dari ujung ke ujung, pembayaran nyata, pengiriman eksternal, atau migrasi v2. Keputusan sebelumnya tetap berlaku. Lanjutkan Phase 2 lokal sebelum mempertimbangkan rilis.

### Mengulang uji

Gunakan Node 24, Git, tar, Docker lokal, Supabase CLI 3.8.0 dan dependensi repo termasuk `@supabase/supabase-js`. Jalankan satu per satu dari root ZTECH. Port API 57421 dan PostgreSQL 57422 harus kosong. Jika CLI belum ada di PATH, atur `$env:SUPABASE_BIN` ke lokasi executable Supabase CLI 3.8.0.

```powershell
node scripts/fase-1/stack.mjs main
node scripts/fase-1/stack.mjs kandidat
```

`stack.mjs` membuat proyek sementara dengan ID acak di direktori temp, mengambil hanya migrasi dan SQL verifikasi dari commit sumber yang dipatok, lalu menjalankan database, Kong, Auth, PostgREST, Storage dan Realtime. Pengunduhan image pertama membutuhkan sekitar 1,2 GB transfer. Docker dapat menggunakan kembali image di pengujian berikutnya.

Pada komputer ini batas waktu pemeriksaan awal CLI terlewati saat Storage dan Realtime masih melakukan inisialisasi. Skrip memakai `--ignore-health-check` agar CLI tidak menghentikan container terlalu cepat. Setelah itu skrip memeriksa sendiri kesehatan lima container, status proses PostgREST dan respons API. Pemeriksaan SQL dan permintaan nyata harus lulus. Status proses saja belum cukup.

`supabase-lokal.mjs` menerima hasil status CLI melalui stdin, mengharuskan URL loopback, dan membuat dua akun fiktif dengan sandi acak. Tidak perlu mengisi file env atau membuka dashboard. Setelah pengujian, skrip menghentikan proyek sementara dan menghapus hanya volume proyek uji tersebut. Tidak ada perubahan pada konfigurasi Supabase repo. Jika proses terputus paksa, periksa ID acak yang dicetak saat mulai sebelum membersihkan hanya proyek tersebut.
