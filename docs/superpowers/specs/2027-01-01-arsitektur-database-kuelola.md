# Kuelola · Arsitektur database dan transaksi

**Phase 0 revisi · 1 Januari 2027 · Target v2**

[Kontrak backend](../../kontrak-backend-v2.md) · [Audit, migrasi dan uji penerimaan](../../fase-0-revisi.md)

## Keputusan inti

Satu aplikasi Next.js di Vercel, satu PostgreSQL di Supabase, banyak toko kue. Auth memberi identitas penjual, Storage menyimpan media, Realtime memicu pembacaan ulang dashboard, Supabase Cron membangunkan proses berkala. Penjual membuka toko dan memutuskan pesanan. Chat web, DM, katalog, tombol dashboard dan asisten penjual menggunakan transaksi yang sama.

**Produksi memberi pembeli 3 jam penuh sejak instruksi pembayaran pertama berhasil terkirim.** Pengujian cepat memberi 2 menit. Menunggu penjual tidak menahan stok dan tidak dibatasi waktu. Setelah persetujuan, penjual dapat menelusuri pesanan yang pengiriman tagihannya gagal. Bukti yang cocok memulai produksi, sedangkan penjual mencatat lunas ketika menyelesaikan transaksi.

| Pendekatan yang dibandingkan | Konsekuensi dan keputusan |
|---|---|
| Pertahankan penagihan sejak pengajuan pada branch pembayaran | Berisiko menagih sebelum penjual memastikan ketersediaan. Manfaatkan komponen QRIS, pemeriksaan foto dan notifikasi. Ganti waktu reservasi dan penagihan. |
| Status transaksi terpisah dalam monolit yang ada | **Dipilih.** PostgreSQL menjaga stok, waktu dan perubahan status secara atomik. Pengiriman eksternal dijadwalkan setelah commit. |
| Pisahkan layanan, pindah ke webhook Instagram | Menambah koordinasi lintas layanan dan perubahan integrasi Meta. Di luar MVP. Pakai Cron 10 detik dan izin API Instagram yang berlaku. |

Model kolom, kode status, batas persis tenggat dan strategi migrasi berikut adalah keputusan desain teknis untuk mewujudkan aturan produk. Penamaan mengikuti skema Indonesia di repo. Detail pustaka internal dan ukuran batch dapat dipilih pelaksana dengan mempertahankan kontrak dan uji penerimaan.

## Batas modul

```mermaid
flowchart LR
  K[Katalog dan chat] --> B[API dan validasi Zod]
  D[Dashboard dan asisten] --> B
  C[Supabase Cron] --> P[API pemicu]
  P --> I[Ambil DM dan simpan pesan]
  I --> A[Agen AI]
  A --> B
  B --> T[Perintah domain dan RPC]
  P --> T
  T --> DB[(PostgreSQL)]
  DB --> Q[Antrean pekerjaan]
  Q --> S[Pesan, bukti, nota dan push]
  S --> T
  DB --> R[Realtime per toko]
  R --> D
```

- `app/api` menentukan identitas, memvalidasi masukan dan menerjemahkan galat. `lib/db` menerapkan otorisasi, membaca data terfilter dan memanggil RPC. Model hanya mengusulkan tindakan lewat alat dengan hak terbatas.
- Setiap perintah yang memengaruhi beberapa baris berjalan di satu transaksi PostgreSQL. Tidak ada panggilan jaringan, model, atau Storage sambil memegang kunci transaksi. Gunakan pekerjaan persisten untuk efek luar.
- Satu pemilik memiliki satu toko. Toko memiliki banyak produk, pelanggan, dan pesanan. Pelanggan dikenali per kombinasi toko, kanal dan identitas kanal. Jangan menyatukan pembeli lintas kanal dari nama saja.

## Relasi target

```mermaid
erDiagram
  AUTH_USERS ||--|| TOKO : memiliki
  TOKO ||--o{ PRODUK : menjual
  TOKO ||--o{ PELANGGAN : melayani
  TOKO ||--o{ TANGGAL_TUTUP : mengatur
  TOKO ||--o{ INTEGRASI_INSTAGRAM : menghubungkan
  PELANGGAN ||--o{ PESAN : mengirim
  PELANGGAN ||--o{ PESANAN : mengajukan
  PESANAN ||--o{ PESANAN_ITEM : memuat
  PRODUK ||--o{ PESANAN_ITEM : dirujuk
  PESANAN ||--o{ REVISI_PESANAN : direvisi
  PESANAN ||--o| PEMBAYARAN : ditagih
  PESANAN ||--o{ RESERVASI : mengalokasikan
  PESANAN ||--o{ BUKTI_BAYAR : diperiksa
  PESANAN ||--o{ REFUND : dikembalikan
  PESANAN ||--o{ MUTASI_PENJUALAN : dicatat
  PESANAN ||--o{ AKSES_DOKUMEN : dibagikan
  TOKO ||--o{ NOTIFIKASI : menerima
```

Diagram menampilkan relasi transaksi utama. Kamus di bawah juga mencakup tabel pendukung. Ini spesifikasi delta terhadap [skema dasar](../../../supabase/migrations/20261231060000_jagalapak.sql) dan [tambahan pembayaran](https://github.com/makhdanramadhan-ui/kuelola/tree/67ef329/supabase/migrations). Langkah rekonsiliasi wajib mendahului migrasi.

## Kamus data dan batas integritas

Waktu kejadian memakai `timestamptz`. Jadwal harian memakai `date` dan `time` di Asia/Jakarta. Uang berupa rupiah bulat. Pertahankan kolom uang `integer` yang ada, hitung dan jumlahkan dengan `bigint`, tolak total di luar 1–2.147.483.647 untuk order yang diajukan. Draf boleh nol. Gunakan `text` dengan CHECK untuk daftar nilai tertutup. Tanda `?` berarti boleh null. Tabel bisnis baru memiliki `id uuid` sebagai PK, `toko_id uuid` FK, `dibuat_pada timestamptz` dan UNIQUE `(toko_id,id)` kecuali kunci khusus di bawah. Semua relasi antartabel milik toko memakai FK gabungan dengan `toko_id`. Tambah kunci unik target sebelum FK. Referensi riwayat memakai RESTRICT, produk yang dihapus menjadi nonaktif.

### Tabel yang dipertahankan dan diperluas

| Tabel | Data dan aturan v2 |
|---|---|
| `toko` | Pertahankan pemilik unik dari Auth, slug unik dan status `persiapan → aktif`. Tambah `buka_pukul, tutup_pukul time`, `hari_buka smallint[]` (0 Minggu sampai 6 Sabtu, baku semua), jam seragam, buka < tutup. `jam_buka` teks menjadi tampilan kompatibilitas. `tanggal_tutup` mengalahkan jadwal mingguan. Jam lama yang ambigu perlu dikonfirmasi pemilik. |
| `toko` · pembayaran dan antar | `cara_bayar` bernilai `di_muka/saat_ambil`. Toko lama dengan null memakai saat serah terima sampai dikonfigurasi. Di muka butuh QRIS atau rekening dan identitas penerima. `ongkir integer?` null menonaktifkan antar, 0 gratis, positif tarif tetap. `wilayah_antar` dikonfirmasi pemilik. Simpan `logo_url text?, gaya text, foto_sampul text?`. Kolom jarak dan koordinat disiapkan untuk tahap selanjutnya. |
| `produk`, `pengetahuan`, `tanggal_tutup` | Stok fisik ≥ 0, harga > 0, cara jual `siap/preorder`. Pertahankan detail wajib, urutan, foto, aturan per topik dan tanggal libur unik per toko. Jangan izinkan stok fisik baru di bawah jumlah ditahan atau perubahan cara jual saat masih dialokasikan. |
| `pelanggan` | UNIQUE `(toko_id,kanal,id_kanal)`. Tambah `mode_percakapan` bernilai `ai/menunggu_penjual/manual`, `manual_sampai timestamptz?` hanya untuk manual, `balasan_penjual_pada timestamptz?`. Turunkan `perlu_dibalas` dari mode menunggu. |
| `pesan` | Tambah toko dari pelanggan, `id_pesan_kanal text?`, `waktu_kanal timestamptz?`, `diterima_pada timestamptz` dari server dan `akun_kanal text`. Unik per toko, akun kanal, arah dan ID pesan eksternal saat terisi. Pertahankan `wa_message_id` selama transisi. Jangan simpan tautan foto bukti publik di chat. |
| `pesanan` | Tambah `versi integer ≥ 1`, `perlu_rekonsiliasi boolean`, `diajukan_pada, selesai_pada, dibatalkan_pada timestamptz?`, `alasan_batal text?`, `cara_terima`, `jam_ambil time`, `alamat_antar text?` dan `ongkir integer`. `tanggal_ambil` dan jam juga berlaku untuk antar. `diputuskan_pada` menandai keputusan penjual, bukan tanggal omzet. Satu draf per pelanggan. |
| `pesanan_item` | Tambah FK toko ke pesanan dan produk, simpan nama, jumlah, harga, cara jual dan detail saat konfirmasi. Satu atau beberapa baris per produk dengan detail berbeda. Agregasikan per produk saat cek stok. |
| `bukti_bayar` | Pertahankan FK `(toko_id,pelanggan_id,pesanan_id)`. Tambah `pesan_id` unik per toko, `dikirim_pada, diterima_pada`, `dinilai_pada?`, `tepat_waktu boolean?`, `nomor_percobaan smallint?` (1–5) dan `dihapus_pada?`. Status `belum_dicek/cocok/tidak_cocok`. Jalur foto privat boleh kosong sebelum unduhan selesai atau setelah pembersihan. Simpan referensi kanal privat untuk pemulihan unduhan. Satu nomor percobaan non-null unik per pesanan. Satu bukti cocok per order. Sidik atau referensi yang telah cocok tidak boleh dipakai ulang di toko itu. |
| `langganan_notifikasi` | Endpoint push dan kunci hanya dapat diakses server. Pisahkan preferensi kategori di `toko.preferensi_push jsonb` dengan daftar kategori terbatas. Mematikan push tidak menghapus riwayat. |
| `pesan_pendamping`, `jejak_agen` | Simpan riwayat pendamping, asisten dan jejak alat yang disamarkan. Bedakan peran `pendamping/asisten/toko` pada jejak. Larang token, lampiran, bukti mentah dan kredensial di konteks, log dan jejak. |

### Tabel transaksi baru

| Tabel | Kolom utama, relasi dan kendala |
|---|---|
| `revisi_pesanan` | `pesanan_id, versi_dasar int, rincian jsonb, status, dikonfirmasi_pada?`. Rincian hasil kalkulasi server, satu usul terbuka per order. Saat usul disimpan, naikkan versi order dan simpan versi hasil sebagai `versi_dasar` yang harus dikonfirmasi. Buang usul kedaluwarsa bila versi telah berubah. Status `diusulkan/diterapkan/gugur`. Konfirmasi harus terikat pelanggan, ID usul dan versi dasar. |
| `pembayaran` | UNIQUE `(toko_id,pesanan_id)`. `metode, status, nominal integer, dana_diterima integer?, tujuan_snapshot jsonb, durasi_detik int, instruksi_terkirim_pada?, kedaluwarsa_pada?, lunas_pada?`. Ambil metode, nominal dan tujuan saat disetujui. Status pada bagian berikut. Pasangan waktu tagihan sama-sama kosong atau terisi. Durasi 10800 detik produksi, 120 detik uji. Saat serah terima tidak ada tenggat. |
| `reservasi` | `pesanan_id, jenis, produk_id?, tanggal?, jumlah integer > 0, status`. Jenis `stok` punya produk, tanpa tanggal. Jenis `slot` punya tanggal, tanpa produk dan jumlah 1. Unik per order dan produk untuk stok, satu baris slot per order pre-order. Status `ditahan/digunakan/dilepas`. Saat produksi, ubah semua alokasi ke `digunakan`, termasuk slot. Pemulihan menggunakan baris yang sama dan mencatat transisi. |
| `refund` | `pesanan_id, nominal integer > 0, alasan, status, transfer_pada?, foto?, dihapus_pada?`. Status `menunggu_bukti/tercatat/dibatalkan`. Jumlah semua refund aktif dan tercatat tidak boleh melebihi dana yang dikonfirmasi penjual, maksimal total order. Transfer manual harus punya waktu dan foto ketika dicatat. |
| `mutasi_penjualan` | Catatan permanen `pesanan_id, jenis, refund_id?, nilai bigint, terjadi_pada`. Satu baris positif `penjualan` per order selesai dan lunas, paling banyak satu baris negatif `refund` per refund atas penjualan tersebut. FK refund juga harus cocok dengan order. Koreksi lewat mutasi terlacak. |
| `notifikasi` | `kategori, kunci_peristiwa, pesanan_id?, pelanggan_id?, dibaca_pada?, perlu_tindakan boolean, selesai_pada?, kedaluwarsa_pada?, pengingat_ke smallint, pengingat_berikutnya?`. Unik per toko dan peristiwa. Pengingat 0–2. Pisahkan status baca dari resolusi. |

### Penyimpanan internal server

Tambahkan juga `public.kasus_pesanan` dengan `toko_id,pesanan_id,jenis,status,alasan,dana_diterima?,dibuat_pada,ditutup_pada?` dan ID UUID. Jenis `pembatalan/sengketa_dana/bukti_telat/stok`. Satu kasus terbuka per jenis dan order. Status `terbuka/ditutup`. Gunakan FK gabungan dan hak hanya server. Sengketa atau pembatalan terbuka memblokir penyelesaian dan pembersihan bukti. Penutupan tidak mengubah pesanan kecuali melalui perintah domain yang sesuai. Catat pembatalan yang ditolak dan jadwal ulang di riwayat. Untuk bukti ambigu, kaitkan objek privat sementara ke `pesan.id` dengan metadata kandidat di pekerjaan server, tanpa menaruh foto di teks chat.

Di schema `private`, pertahankan `kuota` dan kunci `pemicu`. Tambahkan tabel berikut dengan hak akses terbatas. Jangan memaparkan schema internal ke API browser.

| Tabel | Tanggung jawab |
|---|---|
| `integrasi_instagram` | `toko_id, akun_ig, token_terenkripsi, aktif, kursor, diperbarui_pada`. Indeks unik parsial untuk satu akun aktif per toko dan satu toko aktif per akun. Identitas akun lama `ig_account_id` dipetakan dan diverifikasi sebelum rotasi. Rahasia hanya dibuka oleh server. |
| `akses_dokumen` | `toko_id, pesanan_id, jenis, sidik_token UNIQUE, terbit_pada, berlaku_sampai?, dicabut_pada?`. Jenis `lacak/nota`. Satu token tidak dicabut per jenis per order, nilai acak kuat, simpan sidik untuk verifikasi serta salinan terenkripsi terbatas untuk pengiriman ulang. Saat penerbitan ulang cabut token lama satu transaksi. |
| `operasi` | `toko_id, aktor, aksi, kunci, sidik_input, hasil_minimal, dibuat_pada`. Unik toko + aktor + aksi + kunci. Hasil minimal berisi ID dan versi, tanpa token. |
| `pekerjaan` | `toko_id, jenis, kunci_unik, referensi, status, coba, tersedia_pada, dikunci_sampai?, id_eksternal?, galat?`. Unik per toko, jenis dan kunci. Status `siap/berjalan/berhasil/perlu_cek`. Simpan referensi, redaksi galat dan masa sewa untuk pemulihan. |
| `riwayat_pesanan` | `toko_id, pesanan_id, versi, aksi, pelaku, status_awal, status_akhir, alasan?, terjadi_pada`. Unik per order dan versi. Rekam perubahan, pemeriksaan manual, pembatalan dan pemulihan tanpa menyimpan data sensitif. |

### Indeks dan akses

Untuk mengirim ulang tautan dan membuka nota dari pelacakan, simpan salinan token terenkripsi terpisah di `private.akses_dokumen.token_kirim` dengan kunci khusus di pengelola rahasia server. Gunakan sidik untuk pencarian. Jangan simpan token terbuka di riwayat chat, pekerjaan atau operasi. Hapus salinan saat dicabut atau kedaluwarsa. Jika tautan pelacakan kedaluwarsa sebelum pemulihan sah, cabut dan terbitkan pengganti saat pulih.

- Indeks `pesanan(toko_id,status,tanggal_ambil,id)`, `reservasi(toko_id,produk_id)` untuk stok ditahan, `reservasi(toko_id,tanggal)` untuk slot aktif, `pembayaran(kedaluwarsa_pada,pesanan_id)` parsial saat menunggu pembayaran. Tambah indeks `mutasi_penjualan(toko_id,terjadi_pada)`, `notifikasi(toko_id,dibuat_pada desc,id)`, antrean pengingat, bukti untuk retensi dan `pekerjaan(status,tersedia_pada)`.
- Auth membuat toko lewat trigger. Aktifkan RLS di semua tabel publik. Pengunjung membaca proyeksi melalui server. Penjual hanya membaca kolom yang diizinkan lewat relasi `toko.pemilik_id = auth.uid()`. Cabut akses langsung ke tabel bukti, pembayaran, refund, antrean dan langganan. Server memeriksa pemilik dan menyaring `toko_id` pada setiap operasi meski memakai service role. Batasi Realtime pada pesanan dan pelanggan milik sendiri. Pindahkan atau sembunyikan token lama sebelum publikasi. Pastikan pencarian FK PostgREST eksplisit bila ada dua relasi yang mungkin.
- RPC mutasi hanya untuk server. Cabut EXECUTE dari PUBLIC, anon dan authenticated. Batasi DML langsung agar semua jalur, termasuk asisten, mengikuti pemeriksaan yang sama. Gunakan hak minimum, nama schema eksplisit dan search_path tetap. Foto produk dan QRIS publik, bukti bayar dan refund privat maksimal 4 MiB dengan pemeriksaan isi JPEG, PNG atau WebP. Tautan baca sementara maksimal 5 menit dan tidak melebihi umur objek. Hapus objek yatim setelah unggahan gagal dihubungkan.

## Siklus pesanan dan pembayaran

```mermaid
stateDiagram-v2
    [*] --> draf
    draf --> menunggu
    draf --> dibatalkan
    menunggu --> ditolak
    menunggu --> dibatalkan
    menunggu --> disetujui
    disetujui --> diproses
    disetujui --> dibatalkan
    diproses --> siap_diambil
    diproses --> siap_dikirim
    diproses --> dibatalkan
    siap_diambil --> selesai
    siap_diambil --> dibatalkan
    siap_dikirim --> selesai
    siap_dikirim --> dibatalkan
    dibatalkan --> disetujui: pulih dari timeout dengan bukti tepat waktu
```

| Peristiwa | Pesanan dan pembayaran | Efek dalam satu transaksi |
|---|---|---|
| Konfirmasi lewat chat atau katalog | `draf → menunggu`, tanpa pembayaran | Rekam harga dan detail yang disetujui. Tidak ada reservasi, nota atau tenggat. Beri tahu penjual. |
| Revisi oleh pembeli | Tetap `menunggu` | Kalkulasi ulang harga, ongkir, jadwal dan stok. Setelah pembeli mengonfirmasi, ganti item atomik dengan ID order tetap, naikkan versi dan beri tahu penjual. Usulan terbuka mencegah persetujuan sampai dikonfirmasi atau dibuang. |
| Penjual menolak | `menunggu → ditolak` | Alasan wajib. Tidak ada debit stok atau tagihan. |
| Penjual menerima | `menunggu → disetujui`, `belum_ditagih` untuk di muka | Cek ulang versi, ketersediaan, harga dan jadwal. Simpan reservasi, snapshot pembayaran, akses pelacakan dan pekerjaan pengiriman. Jika total berubah, pelanggan mengonfirmasi ulang dahulu. |
| Bayar saat pengambilan atau penyerahan | `disetujui → diproses`, `saat_serah` | Lanjut produksi pada transaksi persetujuan. Tidak ada pemeriksaan foto, tagihan atau timer. Nama metode wire tetap `saat_ambil` untuk kedua cara penerimaan. |
| Instruksi di muka terkirim | `disetujui`, `menunggu_bayar` | Catat waktu penerimaan oleh API kanal atau commit pesan web yang bisa dibaca, sekali. Simpan tenggat absolut. Kirim ulang tidak menggeser nilai. |
| Bukti diterima tepat waktu | `disetujui`, `memeriksa` | Simpan identitas pesan dan waktu sebelum unduh atau AI. Tahan sumber daya hingga hasil. |
| Cocok atau diterima penjual | `disetujui → diproses`, `bukti_cocok` | Mulai produksi, gunakan stok, buat notifikasi sesuai jam buka. Jangan menandai lunas dari foto. |
| Bukti tidak cocok | `menunggu_bayar` atau `perlu_cek` | Kirim alasan dan tawarkan ulang selama waktu tersisa dan jumlah gagal < 5. Ketika batas waktu atau percobaan habis, atau foto tak terbaca, teruskan ke penjual dan tetap tahan stok. |
| Tidak ada bukti saat lewat tenggat | `dibatalkan`, `kedaluwarsa` | Lepas alokasi, simpan alasan `waktu_habis` dan beri kabar. |
| Siap | `diproses → siap_diambil/siap_dikirim` sesuai `cara_terima` | Perbarui pelacakan. Pembayaran belum lunas. |
| Penjual menyelesaikan | `siap_diambil/siap_dikirim → selesai`, `lunas` | Saat serah terima, catat satu waktu selesai dan lunas, satu mutasi penjualan serta satu penerbitan nota. |
| Pembatalan sah selain timeout | `dibatalkan`, `dibatalkan` bila ada tagihan | Lepas alokasi sekali, hentikan tugas yang tidak relevan. Refund, bila ada, dicatat terpisah. |
| Pengembalian dana sesudah selesai | Tetap `selesai`, `lunas` sebagai peristiwa historis | Status refund dihitung terpisah dari nominal tercatat. Kurangi omzet pada waktu transfer tanpa mengubah periode penjualan. |

Setiap peralihan di luar aturan ini ditolak. `ditolak` dan `selesai` tidak dibuka kembali. Pengecualian pemulihan hanya berlaku untuk `waktu_habis`. Pengalihan ke penjual mempertahankan status bisnis, kecuali pembayaran yang memerlukan pemeriksaan.

## Transaksi dan perebutan stok

1. Autentikasi, cek toko dan idempotensi. Untuk setiap perintah, kunci baris dengan urutan tetap yaitu toko → pelanggan → pesanan → pembayaran → produk menurut ID → reservasi menurut jenis dan ID → bukti atau refund. Pembaruan jadwal, stok, kapasitas dan keputusan pesanan menggunakan kunci toko yang sama. Pekerja mengambil kandidat tanpa memegang kunci pesanan dulu, lalu memeriksa ulang syarat di bawah kunci. Proses satu order per transaksi.
2. Bandingkan `versi` yang dibaca klien dengan versi terkini di dalam transaksi. Tambah satu per perintah domain sukses yang mengubah agregat, termasuk pembaruan pembayaran, lalu catat riwayat. Pembacaan, pengulangan identik dan galat tidak mengubah versi. Gunakan versi dari konfirmasi asli, jangan menyegarkan otomatis saat mengeksekusi. Jika duplikat, cek kunci operasi sebelum versi.
3. Validasi tanggal dan jam WIB, hari buka, tanggal libur, batas minimal pre-order, kombinasi antar, produk aktif, detail wajib dan total. Jika stok, jadwal atau slot gagal, rollback semua perubahan order. Untuk stok kurang, buat kasus negosiasi manual lewat transaksi terpisah yang memeriksa ulang order dan versi agar tidak menggandakan peringatan.
4. `tersedia = produk.stok − jumlah reservasi stok ditahan`. Saat menerima, simpan alokasi tanpa memotong fisik. Saat masuk produksi, kurangi fisik sekali dan ubah reservasi menjadi `digunakan`. Lepas dari `ditahan` tanpa menambah fisik. Lepas dari `digunakan` dengan mengembalikan jumlah sekali pada pembatalan penuh, lalu ingatkan penjual mengecek stok nyata. Refund saja tidak melepaskan stok.
5. Satu order dengan satu atau banyak item pre-order memakai tepat satu slot untuk tanggal itu, juga untuk keranjang campuran. Hitung slot ditahan dan digunakan termasuk yang sudah selesai. Saat jadwal berubah, kunci dan validasi tanggal tujuan lalu pindahkan slot sekaligus. Jika gagal, tanggal lama tetap. Stok untuk barang siap tetap dialokasikan.
6. Kanal `uji` hanya mensimulasikan hasil. Jangan menahan atau memotong stok, menghitung slot komersial, memasukkan omzet atau mengirim pesan, push maupun tagihan nyata. Gunakan dua toko fiktif pada database terisolasi untuk menguji jalur komersial sebenarnya.
7. Catat seluruh hasil dan antrean dalam commit yang sama. Proses efek eksternal sesudah commit. Jika penyedia mungkin sudah menerima kiriman namun respons hilang, tandai perlu cek dan rekonsiliasi sebelum mengulang. Jangan menjanjikan pengiriman eksternal tepat satu kali.

### Tenggat, batas dan pemulihan

```text
kedaluwarsa_pada = instruksi_terkirim_pada + durasi_detik
produksi  08.05.00 WIB → 11.05.00 WIB  (10.800 detik)
uji       08.05.00 WIB → 08.07.00 WIB  (120 detik)
```

- Definisi teknis batas inklusif adalah `dikirim_pada <= kedaluwarsa_pada`. Proses kedaluwarsa hanya saat waktu database > tenggat. Perlambatan Cron tidak memperpanjang hak bayar. Gunakan waktu asli kanal yang tervalidasi atau waktu penerimaan server untuk web. Jangan percaya waktu dari body pembeli, model atau gambar. Instruksi awal menyebut durasi. Jika menampilkan jam tenggat, baca nilai tersimpan setelah keberhasilan pengiriman.
- Jika pengiriman gagal atau hasilnya ambigu, pertahankan `belum_ditagih` tanpa tenggat dan tandai penjual untuk rekonsiliasi, kirim ulang setelah kegagalan pasti, atau batalkan. Bukti ketika waktu kirim belum dapat dibuktikan dialihkan ke penjual. Jangan mengirim tagihan dari alat pengajuan. Cron yang sama boleh memproses DM dan kedaluwarsa, selalu cek ulang baris saat dikunci.
- Simpan pesan masuk unik sebelum pemrosesan lambat. Tautkan ke tagihan milik pelanggan yang benar melalui kode atau konteks tunggal. Bila ambigu, minta pilihan dan tunda keputusan kedaluwarsa untuk kandidat yang relevan hingga identitas terpecahkan. Foto tanpa konteks tagihan tidak boleh menahan semua pesanan. Pertahankan waktu asli ketika memilih. Pemrosesan per order berurutan. Bukti duplikat pesan, kegagalan unduh dan gangguan model tidak menambah percobaan. Jangan memproses otomatis setelah lima hasil tidak cocok. Hasil AI yang tiba setelah keputusan manual tidak boleh menimpanya.
- Bukti tepat waktu yang masih diproses mengalahkan pembatalan. Hasil cocok memulai produksi. Jika hanya ada bukti salah saat tenggat, meski baru sekali, pindahkan ke `perlu_cek`. Tidak ada batas otomatis selama pemeriksaan penjual. Bukti yang benar-benar terlambat selalu memerlukan penjual. Jika saat tenggat tidak ada bukti tepat waktu, lepaskan stok sebagaimana timeout, lalu buat kasus pemeriksaan dana terpisah untuk bukti yang terlambat.
- Jika pembatalan otomatis sudah terlanjur terjadi, cek alasan, waktu bukti, status, tanggal, stok dan slot di bawah kunci. Pulihkan reservasi untuk pesanan semula hanya bila semuanya sah. Pertahankan tenggat asli dan periksa foto tanpa menagih lagi. Jika tak tersedia, tetap batal, buat kasus penjual untuk penyelesaian dana tanpa merampas stok order lain. Pembatalan sengaja tidak pernah dipulihkan otomatis. Jika bukti tiba setelah pembatalan sengaja, teruskan untuk pemeriksaan dana tanpa pemulihan.

### Keputusan teknis untuk kejadian bersamaan

| Situasi | Aturan pelaksanaan v2 |
|---|---|
| Jam penyerahan lebih dekat dari batas bayar | Tampilkan peringatan saat persetujuan dan saat kirim. Jangan memendekkan masa bayar. Tolak persetujuan jika jadwal sudah lewat. Bila jadwal terlewat sebelum instruksi berhasil dikirim atau sebelum produksi, buka kasus `jadwal` untuk penjual. Lindungi bukti tepat waktu. Jangan menjanjikan pemenuhan otomatis pada jadwal lampau. Jika tagihan sudah berjalan, aturan timeout tetap berlaku. |
| Respons pengiriman hilang | Hanya layanan server boleh mencatat sukses pertama, berdasarkan ID pesan dan waktu terkonfirmasi dari penyedia atau commit pesan web. Penjual dapat memicu pemeriksaan ulang. Jika hasil tetap tak diketahui, tandai `perlu_cek` pada pekerjaan, pertahankan `belum_ditagih` dan izinkan pembatalan terkontrol. Jangan mengarang waktu dari klik penjual. Kirim ulang hanya setelah kegagalan terdahulu terkonfirmasi. |
| Beberapa tagihan mungkin terkait | Simpan himpunan kandidat privat pada saat pesan masuk, terbatas pada toko, akun, pelanggan dan tagihan yang masuk akal. Hanya kandidat itu ditahan. Pilihan eksplisit pembeli atau tindakan `kaitkan-bukti` oleh penjual dengan alasan memilih satu order. Penjual boleh mengeluarkan kandidat yang tidak sesuai. Jika tidak ada kandidat tersisa, simpan kasus pemeriksaan dana tanpa menahan stok. Kunci kandidat menurut ID, lepaskan penundaan lainnya dan hitung ulang kedaluwarsa dengan tenggat asli. |
| Pembatalan atau sengketa terbuka saat bukti cocok | Simpan hasil, pertahankan alokasi dan tunda produksi baru sampai penjual memutuskan. Periksa kasus lagi di bawah kunci sebelum memotong stok. Jika pengajuan ditolak atau kasus diselesaikan dengan jadwal baru, lanjutkan dari hasil tersimpan secara idempoten. Jika produksi sudah dimulai, jangan mengembalikan stok sebelum keputusan pembatalan penuh. |
| Perubahan jadwal | Penjual menyepakati jadwal dengan pembeli di chat. Tindakan `jadwal_ulang` menyertakan ID pesan masuk yang menyetujui jadwal untuk order dan versi itu. Server memeriksa hubungan pesan dan konfirmasi terstruktur. Pertahankan slot lama sampai perubahan berhasil. Tidak ada hitung mundur baru. |
| Salah mengajukan refund | Penjual dapat membatalkan kewajiban berstatus `menunggu_bukti` dengan alasan setelah memastikan transfer belum dilakukan. Simpan jejak, lalu buat pengajuan baru jika perlu. Nominal dana masuk dikunci saat pertama dikonfirmasi, maksimal total order. Nilai yang berbeda pada pengajuan ulang ditolak dan perlu rekonsiliasi. Refund yang sudah tercatat tidak dapat dibatalkan lewat endpoint ini. |

Tambahkan jenis kasus `jadwal` dan `bukti_ambigu` pada `kasus_pesanan`. Simpan kaitan ke pesan asal, waktu, daftar kandidat serta pelaku keputusan di riwayat privat. Untuk kasus tanpa order yang dapat dipastikan, gunakan pekerjaan `perlu_cek` terkait pesan dan pelanggan. Notifikasi tindakan wajib ada. Pesanan selesai menetapkan dana diterima sebesar total bila belum dikunci. Jangan menyelesaikan transaksi yang dananya masih disengketakan.

### Pembatalan, refund dan omzet

Pembeli bisa membatalkan draf, pesanan menunggu atau pesanan di muka yang belum memiliki bukti setelah konfirmasi eksplisit. Bila sudah ada bukti atau produksi telah dimulai, buat permintaan penjual. Penjual boleh menolak, menjadwal ulang atau menyetujui pembatalan penuh dengan refund nol, sebagian atau penuh sesuai dana yang masuk. Setelah selesai, gunakan refund tanpa membatalkan penjualan historis.

Pisahkan pengajuan refund dan pencatatan transfer. Periksa dana dan sisa maksimum di bawah kunci pembayaran, termasuk refund yang sedang menunggu. Refund tanpa penjualan tercatat tidak memotong omzet lain. Saat refund tercatat, simpan bukti privat, waktu transfer, kirim pemberitahuan dan perbarui tampilan nota. Pembatalan sebelum selesai dengan dana diterima memakai nominal yang diakui penjual pada kasus, tanpa mencatat lunas atau penjualan. Sisa yang tidak dikembalikan pada pesanan batal tidak otomatis menjadi omzet.

Omzet bersih = Σ nilai mutasi dalam interval WIB dari tengah malam tanggal awal inklusif sampai tengah malam sehari setelah tanggal akhir eksklusif. Hanya `selesai` dan `lunas` menghasilkan penjualan positif. Refund tercatat menghasilkan satu mutasi negatif saat transfer bila ada penjualan asal. Nilai bersih bisa negatif. Jumlah pesanan dan unit terlaris berasal dari penjualan positif pada periodenya. Refund tidak menghapus jumlah transaksi historis.
