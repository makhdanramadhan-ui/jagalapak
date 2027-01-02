# Serah terima Phase 5 Kuelola ke OpenCode

**Mulai dari pekerjaan yang belum selesai.** Pengguna menyerahkan koordinasi dan implementasi seluruh Phase 5 kepada OpenCode. Lanjutkan dari 5.3 sampai 5.7 tanpa menunggu balasan ORKESTRATOR. Selesaikan kekurangan 5.1 dan 5.2 yang memengaruhi transaksi. Arahan terbaru pengguna menggantikan batas lama yang meminta berhenti di 5.3. Jangan mulai Phase 6 tanpa arahan berikutnya.

## Mulai atau pulihkan sesi

1. Gunakan folder `C:\Users\denny\Desktop\codingan\ztech` sebagai direktori kerja eksplisit. Sesi OpenCode bisa berawal di folder pengguna. Baca `git rev-parse --show-toplevel`, `git status -sb --untracked-files=all`, `git log -3 --oneline`, `git diff` dan `git diff --cached`. Periksa juga isi berkas baru karena belum muncul dalam diff.
2. Saat serah terima, branch `backend/fase-5-1-2` masih berbasis `7481d2c` dari PR #52. Pekerjaan 5.1–5.2, migrasi 17–18 dan `.github/workflows/ci.yml` belum di-commit. Jangan pindah branch, reset, clean, stash atau menimpa pekerjaan yang belum disimpan. Jika keadaan sudah berubah, lanjutkan dari bukti terbaru, tanpa menduplikasi pekerjaan. Pertahankan perubahan rekan. Jangan sertakan `handsoff.md`, `supabase/cek-kesiapan-demo.sql`, konfigurasi lokal atau rahasia dalam commit Phase 5.
3. Baca tabel progres di bawah dan laporan terbaru. Cocokkan dengan berkas aktual dan pesan pengguna di OpenCode. Jika ada tugas yang sudah dikerjakan, cek bagian yang masih terbuka lalu lanjutkan. Hanya satu sesi yang menulis pada folder ini.
4. **Sesuai pilihan pengguna, tidak ada tes lokal.** Boleh membaca kode, menulis tes untuk CI dan meninjau diff. Jangan menjalankan lint, typecheck, build, suite tes, server, Docker, SQL, model atau pengiriman pesan nyata di mesin lokal. Pengujian otomatis dilakukan di GitHub Actions setelah push atau PR yang diizinkan. Bedakan implementasi, review statis, hasil CI, penerapan skema dan verifikasi produksi.
5. Kerjakan langkah teknis yang bisa dilanjutkan sendiri. Jika ada keputusan penting, akses atau izin yang hanya dapat diberikan pengguna, tanyakan langsung di sesi OpenCode dan lanjutkan bagian lain yang independen. Jangan menunggu kuota Codex pulih.

## Catatan progres yang harus diperbarui

| Fase | Kondisi saat serah terima | Langkah berikutnya |
|---|---|---|
| 5.1 Telegram | Selesai & masuk `main` (PR #54), migrasi 17 & audit 0 anomali di production. | Selesai. |
| 5.2 Pengajuan pesanan | Selesai & masuk `main` (PR #54), migrasi 18 & RPC atomik terpasang. | Selesai. |
| 5.3 Revisi dan pembatalan | Selesai & masuk `main` (PR #54), migrasi 19 & audit 0 anomali di production. | Selesai. |
| 5.4 Bukti dan sengketa | Selesai & masuk `main` (PR #57), migrasi 20 & audit 0 anomali di production. | Selesai. |
| 5.5 Pengembalian dana | Selesai & masuk `main` (PR #61), migrasi 21 siap/diterapkan di production. | Selesai. |
| 5.6 Pelacakan dan nota | Selesai & masuk `main` (PR #66), migrasi 22 siap diterapkan di production. | Selesai. |
| 5.7 Integrasi dan serah terima | Matriks 13 tindakan, uji regresi `scripts/fase-5.7/uji.mjs` (ditambah ke CI), `docs/fase-5.md`, dan `docs/handoff-ai-fase-5.md` selesai di `backend/fase-5-7`. | Uji lokal, push PR, dan merge ke `main`. |

Setelah tiap subfase, perbarui tabel ini dan laporan ringkas per subfase. Catat berkas berubah, keputusan, risiko, migrasi baru, status Git/CI, apa yang belum diverifikasi dan langkah pertama berikutnya. Jika sesi perlu diringkas, simpan posisi terakhir di sini terlebih dahulu. Board `sw_d99a11c0` hanya pelengkap. Bila board tidak aktif, lanjutkan dengan dokumen ini dan laporkan langsung ke pengguna.

## Sumber keputusan

- [Kontrak backend v2](kontrak-backend-v2.md) dan [skema 13 perintah penjual](kontrak/perintah-pesanan.schema.json) menentukan masukan, respons, status dan galat. Pertahankan endpoint tambahan yang kompatibel.
- [Arsitektur dan aturan transaksi](superpowers/specs/2027-01-01-arsitektur-database-kuelola.md) serta [skenario penerimaan A01–A15](fase-0-revisi.md) menjelaskan kasus tepi.
- [Phase 2.1](fase-2.1.md), [Phase 3](fase-3.md), [audit Phase 4.1](fase-4.1.md) dan [laporan 5.1–5.2](fase-5.1-5.2.md) menjelaskan fondasi, hasil terdahulu dan batas verifikasi. Abaikan arahan lama untuk menjalankan tes lokal.
- Pertahankan modular monolith Next.js, TypeScript, Zod dan Supabase PostgreSQL. Gunakan layanan serta RPC yang ada. Pertahankan AI Builder, dukungan berbagai toko, tema, satuan, ambil atau antar, kanal pelanggan, Google, preferensi push dan pengelolaan produk. Jangan menggabungkan ulang PR lama #17 atau #36 secara utuh.

## Aturan yang berlaku untuk seluruh Phase 5

- Penjual berasal dari sesi yang divalidasi server. Identitas pelanggan berasal dari sesi per toko atau kanal yang diverifikasi. Abaikan klaim identitas dari teks AI. Periksa Origin, otorisasi, kepemilikan dan cakupan toko sebelum membaca hasil lama atau memeriksa versi. Akses lintas toko memberi 404. RPC mutasi internal hanya untuk server. Jaga RLS, izin Storage privat, batas unggahan dan rahasia.
- Gunakan versi positif untuk perubahan pesanan. Kunci baris terkait dengan urutan konsisten, cek versi dan status dalam satu transaksi. Jika data berubah, minta konfirmasi baru. Jangan menyetujui versi baru secara diam-diam. Satu aksi logis memakai satu `Idempotency-Key` hingga percobaan ulang selesai. Kunci sama dan masukan sama mengembalikan hasil yang sama. Masukan berbeda menghasilkan 409 `kunci_berbeda`. Ikat kunci pada toko, aktor, tindakan, objek dan sidik masukan termasuk versi serta lampiran.
- Harga, ongkir, stok tersedia, jadwal dan kapasitas dihitung server. Pesanan menunggu belum menahan stok atau slot, belum ditagih dan tidak memiliki timeout persetujuan. Setelah persetujuan, tahan alokasi untuk bayar di muka. Bayar saat serah langsung masuk produksi sesuai RPC. Pesanan campuran memakai slot sekali. Stok tidak boleh negatif atau terpotong dua kali.
- Bayar di muka memiliki tenggat 3 jam sejak instruksi pertama **berhasil terkirim**. Kirim ulang tidak menggeser tenggat. Durasi 2 menit hanya untuk uji terisolasi. Kanal uji tidak memengaruhi stok, omzet, nota atau pesan nyata. Bukti tepat pada batas waktu tetap sah. Gunakan waktu kanal tervalidasi atau waktu penerimaan web. Pertahankan eskalasi pemeriksaan macet setelah 2 menit sebagai aturan terpisah.
- Bukti cocok dapat memulai produksi dan memicu notifikasi penjual. Status lunas, penjualan dan nota pertama hanya muncul saat penjual menyelesaikan serah terima. AI tidak boleh mengesahkan uang masuk, menandai refund sudah ditransfer atau menghapus toko. Pertahankan Cron Instagram, antrean, batas percobaan dan pengalihan percakapan ke penjual. Jangan mengganti integrasi Instagram menjadi webhook.

## 5.1 dan 5.2 — Tuntaskan risiko yang tersisa

- Tinjau `lib/telegram/terima.ts`, `lib/telegram/webhook.ts`, SQL 17 dan [audit Telegram](../supabase/audit-telegram-fase-5-1.sql). Saat satu chat memilih toko A lalu B, pesan duplikat atau terlambat tidak boleh mengalihkan kembali ke A. Bila pilihan ambigu atau toko nonaktif, minta pelanggan memilih kembali. Hindari pembaruan riwayat kanal lain saat mengisi data Telegram. Pastikan kolom waktu yang dirujuk tersedia pada skema target.
- Tinjau SQL 18, `lib/agen/pesan-langsung.ts`, `lib/agen/penyimpanan-supabase.ts`, `lib/klien/api.ts`, formulir dan route katalog. Validasi `total_dikonfirmasi` termasuk ongkir. Minta konfirmasi ulang bila berubah. Simpan dan ajukan secara atomik. Hasil harus memuat `diajukan, kode, versi, status`. Jangan menghasilkan pesanan kedua setelah respons hilang, termasuk bila draf atau stok telah berubah sejak transaksi pertama.
- Pertahankan kunci tindakan yang sama saat pelanggan mengirim ulang chat atau foto. Turunkan kunci operasi agen dari identitas pesan serta jenis langkah saat pengulangan. Hindari UUID baru untuk aksi yang sama. Periksa penyimpanan sesi pertama, kunci unik kanal dan pengulangan dengan isi berbeda. Pastikan kegagalan setelah commit tidak menghilangkan pesan atau menggandakan notifikasi. Gunakan antrean yang sudah ada atau catatan pengiriman tahan gagal. Jangan mengirim ulang secara buta bila hasil kanal belum pasti.

## 5.3 — Revisi dan pembatalan

- Mulai dari `revisi_pesanan_v2`, `lib/agen/alat-toko.ts`, penyimpanan agen, `lib/db/pesanan.ts`, `app/api/pesanan/[id]` dan dashboard detail. Hubungkan `usul_revisi` dan `jawab_revisi`. Tampilkan selisih rincian dan total baru. Simpan usulan terpisah. Terapkan hanya setelah persetujuan nyata pelanggan untuk kode, usulan dan versi yang tepat. Pembuangan usulan menjaga rincian awal.
- Saat usulan terbuka, cegah persetujuan penjual termasuk lewat asisten. Bila perubahan 3 menjadi 5 item bersamaan dengan persetujuan lama, hanya satu transaksi boleh berhasil. Dashboard harus menampilkan versi terbaru dan alasan bila perlu memuat ulang.
- Lengkapi `batalkan_pesanan` dengan konfirmasi eksplisit. Draf, menunggu, atau pembayaran di muka tanpa bukti dapat dibatalkan langsung sesuai status. Jika sudah ada bukti atau produksi dimulai, buat kasus untuk penjual dan beri tahu. Pesanan selesai tidak dibatalkan.
- Implementasikan `POST /api/pesanan/[id]/pembatalan` untuk tolak, jadwal ulang atau batalkan. Jadwal baru membutuhkan pesan persetujuan pelanggan yang dapat diverifikasi. Periksa ulang slot. Lepas alokasi dan hentikan pekerjaan usang tepat sekali ketika batal. Bila dana diterima, buat kewajiban refund yang sah sesuai nominal. Pertahankan `tangani-kiriman` untuk masalah pengiriman.

## 5.4 — Pemeriksaan pembayaran dan sengketa

- Lengkapi `kirim-instruksi`, `kaitkan-bukti`, `periksa-bukti` dan `sengketa` pada API pesanan dan dashboard. Gunakan versi, alasan, identitas penjual dan tindakan sesuai kontrak. Hubungkan notifikasi ke layar tempat penjual bisa menyelesaikan kasus. Membaca notifikasi saja tidak menyelesaikan tindakan.
- Hubungkan foto ke pesanan pelanggan sendiri. Jika ada beberapa kandidat, simpan privat, minta kode dan pertahankan waktu kirim asli. Jangan menahan pesanan lain yang tidak relevan. Konfirmasi penerimaan web sesuai kontrak 202 dan proses penilaian lambat di belakang layar. Lindungi bukti yang sudah terkait dari pemindahan maupun pemakaian ulang.
- Maksimal lima hasil tidak cocok. Pengiriman duplikat dan kegagalan layanan tidak menambah percobaan. Tanpa bukti tepat waktu, batalkan otomatis dan lepaskan reservasi sekali. Bukti tepat waktu yang masih diproses mencegah timeout. Jika hanya ada bukti salah saat tenggat, langsung eskalasi walau baru satu percobaan. Selama pemeriksaan manual stok tetap tertahan. Keputusan manual mengalahkan hasil AI usang.
- Pulihkan pembatalan otomatis karena timeout hanya bila bukti sebenarnya tepat waktu, jadwal sah dan stok serta slot masih ada. Jangan pulihkan pembatalan sengaja. Bukti terlambat atau kapasitas habis menjadi kasus dana bagi penjual. Saat dana disengketakan sesudah produksi dimulai, blokir penyelesaian hingga kasus diselesaikan. Hindari menghidupkan endpoint lama `uang-belum-masuk`.

## 5.5 — Refund dan omzet

- Hubungkan `catat_refund_v2` ke `refund`, `refund/[refundId]/bukti`, `refund/[refundId]/batal`, layanan dan dashboard. Pisahkan pengajuan, pencatatan transfer aktual serta pembatalan kewajiban yang masih tertunda. Bukti privat dan waktu transfer yang tidak di masa depan wajib saat pencatatan. Hanya penjual berwenang yang mengonfirmasi transfer.
- Kunci pembayaran, hitung dana yang benar-benar diakui dan kurangi refund tercatat serta yang sedang menunggu. Cegah pengembalian berlebih dan pengulangan transfer. Penjualan hanya untuk pesanan selesai dan lunas. Refund tercatat mengurangi omzet sekali pada tanggal transfer WIB bila ada penjualan asal. Dana pesanan batal tanpa penjualan tidak memotong omzet lain. Jangan hapus riwayat atau ubah total asli.
- Perbarui ringkasan, detail, status nota dan notifikasi. Pastikan perlindungan hapus toko untuk refund tertunda tetap berlaku. Pertahankan nilai bersih negatif bila memang terjadi.

## 5.6 — Pelacakan, nota digital dan PDF

- Audit halaman nota dan `antre_nota_v2` sebelum menambah kode. Lengkapi `GET /lacak/[token]` sejak pesanan disetujui. Pelacakan hanya untuk membaca status dan rincian yang diizinkan. Jangan membocorkan alamat privat, bukti, rekening, identitas internal atau token lain. Tautan pelacakan tidak dapat menerbitkan nota.
- `GET /nota/[token]` dan `GET /nota/[token]/pdf` memerlukan pesanan selesai dan lunas serta token nota yang masih berlaku. Hasil PDF sesuai versi digital dan mencantumkan status refund terbaru. Sediakan akses dari pelacakan hanya jika hak nota masih berlaku. Pertahankan pengiriman setelah selesai, antrean pengulangan terbatas dan rekonsiliasi bila pengiriman terputus.
- Pelacakan berlaku sepanjang pesanan aktif ditambah 30 hari setelah berakhir. Nota berlaku 30 hari sejak terbit. Dalam uji terisolasi gunakan 2 menit. Kirim ulang dapat menggunakan tautan sah yang sama. Terbit ulang mencabut token lama tanpa memperpanjang pelacakan atau mencatat omzet baru. Batasi permintaan, gunakan `Cache-Control: private, no-store` dan `Referrer-Policy: no-referrer`. Hindari token di log, analitik dan laporan.

## 5.7 — Integrasi, CI dan penutupan

1. Buat matriks 13 tindakan penjual yang menghubungkan skema, route, layanan, RPC, tombol dashboard, otorisasi dan skenario kegagalan. Pertahankan `setujui`, `tolak`, `siap`, `selesai`, `kirim-nota`. Cocokkan delapan tindakan lain dari 5.3–5.5. Jangan menandai fitur selesai hanya karena RPC sudah ada.
2. Cocokkan kontrak AI pembeli, asisten penjual, katalog, notifikasi dan kanal Web, Instagram, WhatsApp, Telegram serta uji. AI penjual memerlukan perintah eksplisit berkode atau konfirmasi terikat versi. Hormati pengambilalihan penjual. AI tetap diam sampai ada balasan penjual dan masa manual berakhir. Foto masuk tetap tercatat. Pertahankan akses ke notifikasi yang memerlukan tindakan hingga kasus selesai.
3. Lengkapi tes regresi untuk CI. Cakup isolasi dua toko, pergantian toko Telegram, retry paralel, stok dan kapasitas terakhir, perubahan harga, revisi bersamaan, tenggat inklusif, lima percobaan, pemulihan dan sengketa, refund sebagian atau penuh, nota dan pencabutan token. Periksa apakah workflow baru benar-benar mencakup migrasi dan perilaku baru. Gunakan layanan tiruan dan database sementara di CI. Jangan mengirim pesan pelanggan, menjalankan model berbayar atau memakai rahasia produksi.
4. Siapkan `docs/fase-5.md` sebagai laporan akhir dan `docs/handoff-ai-fase-5.md` khusus rekan AI. Cantumkan kontrak input dan output, contoh percakapan sukses serta gagal, aksi yang terlarang untuk AI, perubahan antarmuka, risiko dan pekerjaan tersisa. Gunakan data sintetis. Pisahkan status kode, hasil CI dan status produksi secara eksplisit.

## Git, SQL dan rilis

- Produksi terakhir diaudit setelah penerapan manual hingga migrasi 15. Riwayat CLI tidak tersedia. Draf 16 tidak masuk rantai rilis. Jangan replay SQL lama atau menandai migrasi sebagai diterapkan berdasarkan asumsi. SQL 17 dan 18 masih menunggu penerapan. Untuk tambahan berikutnya, cek nomor di repo dan remote terlebih dahulu. Pakai migrasi aditif baru serta audit baca-saja sebelum dan sesudah.
- Siapkan urutan SQL manual bagi pengguna, prasyarat, backup, cara mengenali keberhasilan, pemulihan dan kompatibilitas kode lama. Tinjau risiko deployment aplikasi otomatis sebelum skema tersedia. Jangan mengubah produksi, menjalankan migrasi cloud, merge atau deploy tanpa izin khusus pengguna. Hindari perubahan destruktif dan pemotongan data.
- Pengguna menginginkan CI sesudah push atau PR. Ikuti otorisasi Git yang diberikan langsung pengguna di sesi OpenCode. Bila commit, push atau PR belum diizinkan secara jelas, siapkan ringkasan diff dan minta keputusan langsung di sana saat diperlukan. Jangan menjadikan keputusan publikasi penghalang implementasi lokal. Pilih berkas eksplisit. Jangan force-push atau mengubah branch milik rekan.
- Jika push diizinkan, periksa hasil GitHub Actions dan preview untuk SHA yang tepat. Bedakan kegagalan workflow, konflik, kegagalan aplikasi dan skema yang belum diterapkan. Bila gagal, perbaiki dalam cakupan dan laporkan status aktual. Jangan mengklaim lulus sebelum ada hasil. Biarkan pengguna menentukan merge dan rilis.
- Saat menyerahkan hasil, beri pengguna ringkasan singkat dalam bahasa Indonesia, perubahan yang perlu perhatian, lokasi dokumen, commit/PR jika ada, urutan tindakan pemilik yang masih wajib dan langkah berikutnya. Jangan menggantungkan serah terima pada ORKESTRATOR.
