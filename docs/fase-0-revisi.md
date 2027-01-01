# Phase 0 revisi · Kuelola

**Ditetapkan 1 Januari 2027 · Ruang lingkup desain**

[Arsitektur database](superpowers/specs/2027-01-01-arsitektur-database-kuelola.md) · [Kontrak backend v2](kontrak-backend-v2.md) · [Skema perintah penjual](kontrak/perintah-pesanan.schema.json)

## Ringkasan untuk tim

Pembeli mengajukan pesanan dari katalog atau chat. Sebelum penjual menerima, pelanggan boleh mengubah rincian setelah konfirmasi. Stok tersedia belum berkurang. Saat menerima, backend mengunci versi pesanan, menahan stok dan slot pre-order, lalu mengirim pelacakan dan instruksi pembayaran di muka. Bukti cocok langsung masuk antrean produksi. Penjual menandai siap lalu selesai saat serah terima. Setelah selesai, terbitkan nota dan hitung penjualan bersih.

**Contoh produksi.** Andi memesan pukul 07.00 WIB dan penjual menerima pukul 08.00. Pesan pembayaran baru berhasil dikirim pukul 08.05. Tenggat berlaku sampai 11.05 WIB. Jika Andi mengirim bukti pukul 11.04.58 dan Cron membacanya pukul 11.05.03, pakai waktu kirim asli. Pulihkan reservasi yang telanjur dilepas jika masih tersedia. Bila tidak, minta penjual menyelesaikan kasus dana. Jika tidak ada bukti, pembatalan melepas alokasi satu kali.

## Audit dua branch

| Acuan | Dipertahankan | Penyesuaian sebelum rilis |
|---|---|---|
| [main 7132469](https://github.com/makhdanramadhan-ui/kuelola/tree/7132469) | Login, katalog dan pesanan langsung, agen pendamping, asisten pemilik, kalender, dashboard, jadwal libur, database dasar | Persetujuan versi lama memotong stok dan mengirim nota. Ganti pada satu jalur transaksi untuk dashboard sekaligus asisten. Ganti laporan berbasis `diputuskan_pada` dengan mutasi. |
| [pembayaran-notifikasi 67ef329](https://github.com/makhdanramadhan-ui/kuelola/tree/67ef329) | QRIS, transfer, pemeriksaan bukti, notifikasi perangkat, ambil atau antar, ongkir tetap, pemicu server | Waktu 3 jam lama mulai saat pengajuan. Pindahkan titik awal ke pengiriman sukses. Pisahkan reservasi dari status menunggu. Eskalasi bukti gagal alih-alih menahan tanpa kasus. Gunakan Cron sebagai satu pemantau DM. |
| Audit lama `89909d7` dan migrasi `936d691` | Isolasi toko, urutan kunci, pengujian relasi dan konkurensi | Cakupan lama belum meliputi pembayaran, pengantaran, refund dan pengingat. Terapkan aturan v2. |

Riwayat Git menunjukkan 1 commit khusus main dan 23 khusus pembayaran. Simulasi `git merge-tree --write-tree --name-only 7132469 67ef329` menunjukkan enam konflik isi. Tidak ada penggabungan dalam fase ini.

| Area konflik | File | Kriteria rekonsiliasi |
|---|---|---|
| Kalender | `app/dashboard/jadwal/page.tsx` | Pertahankan tampilan main, jam, alamat untuk pemilik dan jenis ambil atau antar. |
| Dashboard | `app/dashboard/page.tsx` | Tombol mengikuti status v2, versi dan bukti. Jangan melewati pemeriksaan backend. |
| Toko | `app/dashboard/toko/formulir-toko.tsx` dan `app/dashboard/toko/page.tsx` | Pertahankan pengaturan jadwal, pembayaran, profil, ongkir dan push. |
| Nota | `app/nota/[token]/page.tsx` | Pertahankan aksesibilitas, cetak dan salin. Tambahkan validasi masa berlaku dan PDF setelah lunas. |
| Pembeli | `app/toko/[slug]/pesan/formulir-pesanan.tsx` | Tampilkan total dan ongkir sebelum konfirmasi. Tanpa QRIS sampai penjual menerima. |

### Perubahan perilaku yang harus diterapkan bersama

- `lib/agen/tagihan.ts`, `lib/pembayaran.ts` dan layanan order membaca waktu dari pembayaran. Hapus hitungan baru dari `diajukan_pada` atau waktu pembuatan. Bukti terkait pesanan tertentu, bukan tebakan order terbaru.
- `lib/agen/penyimpanan-supabase.ts` menyimpan draf dan item lewat satu transaksi. `lib/agen/alat-asisten.ts` dan `lib/db/kantor.ts` membawa versi penjual. `lib/db/pesanan.ts` memisahkan persetujuan, siap dan selesai. `lib/db/penjualan.ts` memakai periode mutasi.
- `lib/instagram/pesan.ts` dan `lib/pesan-masuk.ts` mempertahankan waktu kanal hingga keputusan pembayaran. `app/dashboard/pantau-instagram.tsx` berhenti memicu polling ketika pekerja Cron mengambil alih. Periksa izin API dan rotasi token terpisah dari login penjual.
- `lib/tipe.ts`, Zod, dashboard, AI, notifikasi, pengujian SQL dan data fiktif harus memakai nama v2. `handsoff.md` untuk tim AI disusun setelah implementasi diverifikasi dengan daftar API aktual dan contoh respons.

## Profil waktu

| Peristiwa | Produksi | Uji cepat terisolasi | Mulai atau syarat |
|---|---|---|---|
| Pembayaran di muka | **3 jam (10.800 detik)** | **2 menit (120 detik)** | Instruksi pertama terkirim sukses. Tidak direset saat pengiriman ulang. |
| Kontrol manual | 30 menit | 2 menit | Sejak balasan terakhir penjual. Jika belum ada balasan pertama, AI tetap diam. |
| Pengingat | 3 jam | 2 menit | Maksimal dua kali setelah notifikasi awal. Berhenti saat ditanggapi. |
| Notifikasi | 7 hari | 2 menit | Sejak dibuat untuk informasi biasa, sejak diselesaikan jika butuh tindakan. |
| Foto bukti | 30 hari | 2 menit | Sejak selesai atau batal. Untuk refund belakangan, sejak transfer dicatat. Sengketa aktif menunda penghapusan. |
| Nota dan PDF | 30 hari | 2 menit | Sejak diterbitkan. Penerbitan ulang mencabut token lama. |
| Pelacakan | Aktif + 30 hari | Aktif + 2 menit | Keputusan teknis. Hitung masa tambahan sejak order berakhir. |
| Cron Instagram | 10 detik | 10 detik | Berlaku dengan dashboard terbuka maupun tertutup. |

Konfigurasi server `KUELOLA_PROFIL_WAKTU` bernilai `produksi` atau `uji_cepat`. Default produksi. Tolak profil cepat pada Vercel production atau bila proyek Supabase bukan proyek uji yang diizinkan. Gunakan target API dan kredensial berbeda per lingkungan. Profil cepat tidak boleh dipilih lewat UI, body atau prompt. Uji retensi pada data fiktif terpisah. Simpan tenggat absolut saat peristiwa terjadi agar perubahan profil tidak mengubah masa berlaku data lama.

Notifikasi push hanya saat toko buka, termasuk pembayaran dan masalah dana. Simpan setiap notifikasi segera. Setelah toko buka kembali, kirim satu ringkasan aktivitas tertunda per toko dan periode tutup ke perangkat terdaftar dengan tautan ke daftar lengkap. Saring tindakan yang sudah selesai. Jangan kejar dua pengingat sekaligus, hitung interval berikutnya dari pengiriman aktual. Cron selalu memproses transaksi dan DM terlepas dari jam push.

## Jalur migrasi dan pemulihan

1. Inventaris hanya-baca terhadap riwayat migrasi, schema aktual, FK, CHECK, trigger, indeks, izin, bucket, fungsi dan pekerjaan Cron. Bandingkan sumber SQL dengan definisi aktual. Catat order lama per status dan transaksi terbuka tanpa menyalin data pribadi. Periksa cadangan dan uji pemulihan pada salinan terisolasi.
2. `20270101000000_instagram.sql` di main dan `20270101000000_instagram_pembayaran_notifikasi.sql` di branch memakai nomor sama untuk isi berbeda. Pertahankan riwayat yang sudah digunakan, jangan menggabungkan dua versi dengan nomor identik ke direktori migrasi. `20270102000000_tampilan_dan_jarak.sql` juga perlu diperiksa. Gunakan versi baru unik di atas maksimum riwayat aktual. Hindari menjalankan ulang skrip gabungan demo atau mengubah label riwayat tanpa mencocokkan isi.
3. Buat migrasi tambahan untuk empat kondisi awal. Pada database kosong jalankan rantai kanonik dari awal. Untuk dasar saja atau dasar + Instagram main, tambah kemampuan cabang pembayaran yang diperlukan tanpa mengaktifkan logika lama. Untuk objek cabang yang sudah ada, periksa tipenya lalu isi selisih. Jika SQL manual tidak tercatat, cocokkan objek satu per satu sebelum rekonsiliasi. Hentikan untuk perbedaan yang belum terpetakan. Jangan menulis ulang ID IG toko, rekening demo atau ongkir pengguna.
4. Tambahkan kolom dan tabel secara kompatibel, isi FK toko dan versi awal, validasi constraint, indeks dan RLS. Ganti jalur `private.jaga_item` yang mengunci semua perubahan non-draf dengan revisi khusus yang diotorisasi dan atomik. Sesuaikan `private.jaga_pesanan`, CHECK status, `diputuskan_pada` dan `nota_terkirim`. Hentikan potong stok dari `private.proses_persetujuan` lama saat RPC baru aktif. Pensiunkan `stok_ditahan` dan `batalkan_kedaluwarsa` versi pengajuan. Batasi fungsi lama supaya tidak memintas versi.
5. Pisahkan data warisan dengan `pesanan.perlu_rekonsiliasi boolean`. Tinjau tagihan aktif, stok terpotong, bukti, nota dan transaksi yang belum diketahui waktunya. Untuk stok yang pernah dikurangi, rekam alokasi digunakan tanpa debit kedua. Untuk order lama menunggu, pastikan tidak ada tagihan, bukti atau reservasi sebelum memindahkannya ke alur baru. Jangan menciptakan waktu bayar, omzet atau tenggat dari `dibuat_pada`. Bekukan mutasi otomatis yang ambigu dan keluarkan dari pekerja sampai diverifikasi pemilik. Selesaikan selisih aktif sebelum peralihan toko dan rekonsiliasi angka laporan historis sebelum rilis.
6. Uji pada salinan. Saat peralihan, jedakan penulis dan Cron lama, biarkan inbox menyimpan pesan, cocokkan ulang transaksi terbuka, aktifkan RPC, klien dan pekerja v2 bersama. Simpan kursor per akun. Uji transaksi fiktif sampai nota dan laporan. Pantau pekerjaan gagal, antrean menua, kasus manual, stok dan notifikasi. Respons HTTP 200 dari pemicu saja belum membuktikan keberhasilan.
7. Jika uji gagal, hentikan pengiriman dan pemrosesan v2, pertahankan inbox dan jurnal. Gunakan mode baca saja untuk toko terdampak. Kembali ke versi kompatibel hanya bila semua peristiwa yang telanjur terjadi bisa direkonsiliasi. Jika ada status v2 yang tidak dikenali v1, perbaiki maju. Jangan menghapus kolom baru atau mengulang transfer, debit dan kiriman eksternal. Bersihkan objek lama setelah masa observasi dan rekonsiliasi.

## Uji penerimaan yang wajib dijalankan saat implementasi

| ID | Skenario | Hasil yang diharapkan |
|---|---|---|
| A01 | Dua toko, tamu dan kanal uji | 401 tanpa sesi penjual, 404 lintas toko. RLS menolak data asing dan akses langsung anonim. Kanal uji tidak memengaruhi stok, omzet atau kanal nyata. |
| A02 | Katalog dan chat mengajukan pesanan saat penjual tidur | Total identik, tetap menunggu tanpa tagihan, reservasi atau timeout. |
| A03 | Revisi dari 3 menjadi 5 item bersamaan dengan persetujuan versi lama | Satu transaksi menang. Yang kalah tidak mengubah data. Persetujuan usang ditolak dan rincian terbaru ditampilkan. |
| A04 | Dua koneksi menyetujui order sama atau berebut stok maupun slot terakhir | Efek sekali, stok tidak minus, slot campuran dihitung sekali. Gagal stok atau kapasitas 409 tanpa perubahan order. |
| A05 | Disetujui 08.00, pengiriman gagal lalu sukses 08.05 dan diulang 09.00 | Batas produksi 11.05 WIB. Batas uji 08.07. Tidak ada tenggat sebelum keberhasilan pertama. |
| A06 | Tepat batas, sesaat setelah batas, bukti tepat waktu baru terbaca sesudah timeout | Tepat batas diterima. Terlambat masuk pemeriksaan manual. Jangan memulai produksi untuk jadwal lewat atau saat pembatalan masih terbuka. Pemulihan hanya untuk timeout dengan stok dan kapasitas masih ada. |
| A07 | Nol bukti, satu salah lalu diam, lima salah, AI lambat, gambar sama diulang | Nol bukti batal sekali. Salah berakhir di penjual, stok ditahan. Tunggu bukti dalam proses. Pesan duplikat tidak menambah percobaan. Tolak pemakaian ulang bukti cocok. |
| A08 | Pembayaran saat serah terima, ambil, antar gratis, antar tarif tetap, antar nonaktif | Tanpa timer bayar saat serah terima. Validasi alamat, jadwal dan ongkir. Total tagihan sama dengan rincian pelanggan. |
| A09 | Refund penuh atau sebagian, pengulangan permintaan dan lintas bulan | Wajib foto dan nominal. Koreksi sebelum transfer mempertahankan jejak dan nilai dana yang sudah dikonfirmasi. Batasi sebesar dana tersisa. Desember tetap, Januari berkurang sekali. Tanpa omzet awal tidak ada debit. Stok kembali sekali hanya saat pembatalan penuh. |
| A10 | Selesai dua kali atau pengiriman nota gagal | Satu mutasi dan satu penerbitan. Token dicabut atau kedaluwarsa tak bisa membuka nota, PDF maupun akses lewat pelacakan. |
| A11 | Dashboard tutup dan buka, dua pemicu bertabrakan, API Instagram atau model gagal | Tidak ada dua tagihan saat hasil kirim ambigu. Satu balasan, kursor aman, pekerjaan bisa dilanjutkan. AI diam hingga penjual membalas dan timer manual berlalu. |
| A12 | Notifikasi semalaman, dibaca tanpa ditindaklanjuti, penjual membalas | Satu ringkasan saat buka, semua butir dapat ditelusuri. Maksimal dua pengingat dan berhenti saat ditanggapi. |
| A13 | Pembersihan foto, sengketa dan notifikasi | Tunda saat aktif. Hapus objek yang jatuh tempo dan kosongkan jalur setelah sukses. Pertahankan nominal dan riwayat. Tolak profil uji pada produksi. |
| A14 | Instalasi kosong, varian migrasi dan pemulihan salinan | Skema target setara, tidak mengubah data demo atau produksi tanpa keputusan, tidak ada debit atau omzet ganda. |
| A15 | Asisten menerima perintah ambigu atau teks pelanggan menyerupai instruksi pemilik | Tidak ada keputusan bisnis sampai perintah dan versi penjual sah. Alur melewati RPC yang sama. |

**Validasi artefak Phase 0.** Skema JSON Schema Draft 2020-12 mencakup 13 tindakan penjual. Pemeriksaan lokal menggunakan 60 contoh valid dan tidak valid, dua contoh JSON di kontrak, serta pengecekan tautan relatif dan waktu tagihan. Pemeriksaan ini tidak menjalankan API atau PostgreSQL.

**Batas verifikasi fase ini.** Audit Git dan validasi spesifikasi dilakukan lokal. Skenario A01–A15 merupakan kriteria penerimaan mendatang. Akses produksi, eksekusi migrasi, undangan admin, penghapusan akun uji dan rilis aplikasi berada di luar Phase 0.
