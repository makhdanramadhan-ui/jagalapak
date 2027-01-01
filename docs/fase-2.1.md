# Phase 2.1 · Pengiriman dan pembayaran Kuelola

Branch lokal `backend/fase-2-1` dari `origin/main` di `350558de244d034b2ef5f92496aea79d562dc08d` setelah PR #30 dan #31. Acuan perilaku ada di [Phase 0](fase-0-revisi.md), [kontrak v2](kontrak-backend-v2.md) dan [arsitektur](superpowers/specs/2027-01-01-arsitektur-database-kuelola.md).

## Perubahan untuk penjual dan pembeli

- [Migrasi tambahan](../supabase/migrations/20270105000000_kiriman_dan_bukti.sql) mempertahankan empat migrasi sebelumnya. Pekerja di `POST /api/pemicu` memakai pemeriksaan `x-pemicu` yang sudah ada. Tetap gunakan satu pemicu Supabase Cron tiap 10 detik. Tidak ada webhook Instagram atau jadwal HTTP baru.
- Tiap panggilan mencoba maksimal lima pekerjaan. Klaim memakai `FOR UPDATE SKIP LOCKED` dengan sewa unik 90 detik. Kanal Instagram dan WhatsApp harus mengembalikan ID pesan. Saat penyedia hanya mengembalikan ID, server memakai waktu menerima konfirmasi. Pesan web dan uji tersimpan bersama hasil dalam satu transaksi. Nominal dan tujuan berasal dari tagihan saat persetujuan.
- `hasil_kiriman_v2` memanggil `catat_instruksi_v2`. Hitung 10.800 detik atau 120 detik untuk kanal uji dari sukses pertama. Tidak ada tenggat saat pengiriman gagal. Kegagalan pasti dicoba lagi setelah 30 dan 60 detik. Sewa yang kedaluwarsa atau respons yang tidak pasti memerlukan pemeriksaan penjual. Jika respons database hilang, pekerja mengulangi pencatatan dengan sewa sama.
- Detail pesanan menampilkan tindakan ketika pengiriman gagal. Periksa percakapan dan dana masuk dulu. Gunakan `POST /api/pesanan/[id]/tangani-kiriman` dengan versi, kunci idempotensi dan aksi `konfirmasi_tidak_terkirim` untuk mengulang sesudah diperiksa. Aksi `batalkan` melepaskan reservasi untuk instruksi yang belum terkonfirmasi dan membuka kasus dana bila hasil kirim tidak pasti. Pekerja tidak mengarang tenggat atau membatalkan pesanan yang mungkin sudah dibayar.
- Pesan masuk menyimpan ID eksternal dan waktu kanal sebelum unduh atau AI. Web memakai waktu penerimaan server. RPC memeriksa ID pesan terhadap toko, pelanggan dan arah. Waktu pada pesan tersimpan mengalahkan parameter waktu. Foto dalam pemrosesan menunda timeout. Setelah dua menit tanpa hasil, kasus dialihkan ke penjual. Foto ambigu, gangguan model dan bukti terlambat tidak boleh memulai produksi otomatis.
- Batas waktu inklusif. Pemulihan hanya berlaku untuk pembatalan otomatis ketika tanggal, stok, slot dan kasus memungkinkan. Bukti yang gagal tepat waktu lalu melewati tenggat atau lima kali tidak cocok memerlukan pemeriksaan penjual. Stok tetap tertahan. Bukti cocok memulai produksi, mengurangi stok sekali dan mencatat notifikasi. Lunas dan omzet baru tercatat saat selesai.
- Penerbitan nota ketika selesai dan lunas sekaligus mengantrekan pengiriman. Kanal uji tidak menerbitkan nota, menahan stok atau menghasilkan omzet. Status `nota_terkirim` menandai keberhasilan pengiriman untuk tautan aktif. `POST /api/pesanan/[id]/kirim-nota` memerlukan `Idempotency-Key`, `versi` dan `terbit_ulang`. Nilai false memakai tautan aktif, true mencabut akses lama dan menerbitkan yang baru. Akses publik memeriksa token, masa berlaku, status lunas, dan status pesanan. Nota lama dengan sidik token yang tidak cocok tidak dibuka otomatis.

## Rekonsiliasi warisan

Angka **12** berasal dari audit ORKESTRATOR. Sesi ini tidak memiliki koneksi baca cloud yang terverifikasi lewat CLI atau konektor dan dashboard terintegrasi meminta login. Tidak memakai ulang kunci dari chat. Jumlah aktual dan rincian per status belum diverifikasi di production.

[Pemeriksaan baca saja](../supabase/rekonsiliasi-baca.sql) menjalankan transaksi `READ ONLY` dengan batas 10 detik dan rollback. Hasil hanya menghitung pesanan per status, tagihan, bukti, reservasi ditahan atau digunakan, nota terkirim, mutasi dan pekerjaan aktif. Sudah diuji dengan data sintetis. Jalankan lewat sesi baca yang berwenang sebelum peralihan. Jika ada pekerjaan aktif, hentikan pemrosesan order terkait hingga selesai diperiksa. Cocokkan bukti dan dana dengan pemilik. Jangan mendebit ulang stok yang sudah digunakan, menciptakan tenggat atau omzet dari waktu pembuatan, atau membuka tanda rekonsiliasi secara massal.

## Cara mengulang pemeriksaan

Gunakan Node 24, dependensi lockfile, PostgreSQL 18 lokal (`PG_BIN` bila perlu), Docker lokal dan Supabase CLI 3.8.0 (`SUPABASE_BIN` bila belum masuk PATH). Port 57421 dan 57422 harus kosong untuk uji integrasi.

```powershell
node scripts/fase-2/migrasi.mjs
node scripts/fase-2/perilaku.mjs
node scripts/fase-1/stack.mjs transaksi
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run test
$env:NEXT_TELEMETRY_DISABLED='1'
$env:NEXT_FONT_GOOGLE_MOCKED_RESPONSES=(Resolve-Path scripts/fase-1/font.cjs).Path
npm.cmd run build
```

Mode transaksi membuat proyek Docker sementara dengan nama acak, menyalin hanya migrasi repo dan memakai Vitest tanpa membaca env proyek. Handler Cron, aplikasi, PostgREST, Storage dan PostgreSQL berjalan dengan data sintetis. Penjadwalan `after` dijalankan langsung di tes. Respons Meta, pembacaan AI, serta push diganti tiruan. Permintaan jaringan selain API loopback dan tiruan ditolak. Skrip membersihkan proyek uji setelah selesai. Tidak perlu mengaktifkan Cron cloud.

## Hasil lokal

| Pemeriksaan | Hasil |
|---|---|
| Migrasi | 5 jalur lulus dengan skema setara. Kosong, dasar, dasar + Instagram, pembayaran, pembayaran + tampilan. |
| Perilaku RPC | 13 kelompok lulus. Kelompok terakhir memuat 10 skenario termasuk sewa habis, gagal tiga kali, batal terkendali, terima ulang, batas inklusif, lima penolakan, stok dan kapasitas habis. |
| Integrasi | Lulus pada proyek Docker terpisah. Dua pekerja paralel, respons 429, duplikat DM, timeout, pemulihan, debit tunggal, nota gagal lalu sukses, pengulangan kunci sama, rotasi tautan, akses lintas toko ditolak dan pemeriksaan agregat sintetis. |
| Lint dan typecheck | Lulus. |
| Unit | 191 tes lulus dalam 21 berkas. |
| Build | Lulus dengan CSS font tiruan dan 34 halaman statis. |

Uji regresi tambahan di Docker memastikan Cron yang masuk sesudah pencatatan DM dan sebelum hasil AI tidak membatalkan pesanan. Dalam simulasi balapan sebaliknya, bukti pukul 11.04.58 WIB yang terlihat saat polling 11.05.03 memulihkan pesanan dengan tenggat 11.05.00. Pemeriksaan waktu pengiriman memakai waktu asli DM. Tidak menunggu tiga jam sungguhan.

`.env.local` menunjuk ke `http://127.0.0.1:54321` dan diabaikan Git. Di `supabase_db_kuelola-dev` objek v2 sudah ada walaupun tabel riwayat CLI hanya berisi dua versi awal. Hanya skrip tambahan 20270105000000 diterapkan langsung lewat psql lokal. Tidak memutar ulang migrasi lama atau menyunting riwayat CLI. Jumlah pesanan lokal tetap 1 dan pekerjaan tetap 0. Jangan menjalankan migrasi lama di atas skema ini tanpa mencocokkan riwayat.

## Batas verifikasi dan penyerahan

Belum memverifikasi jadwal Cron cloud, izin Meta, pengantaran nyata, hasil model asli, tampilan di peramban atau push perangkat. Pemantauan Instagram masih mengikuti jendela polling dan batas pengambilan yang ada. Respons penyedia yang hilang memerlukan pemeriksaan manusia. Tautan nota sebelum perbaikan perlu ditinjau dan bila diperlukan diterbitkan ulang setelah verifikasi dana. Peralihan tetap menunggu pemeriksaan warisan. Tidak ada push, merge, deploy, perubahan OAuth, migrasi cloud atau mutasi production.

Proyek Docker sementara sudah dihentikan. Pembersihan folder sementara percobaan awal `%TEMP%\kuelola-p1-21test9` ditolak kebijakan eksekusi lokal. Folder berada di luar repo dan berisi konfigurasi CLI serta salinan migrasi. Tidak ada file env di sana.
