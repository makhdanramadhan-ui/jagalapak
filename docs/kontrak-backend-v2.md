# Kontrak backend Kuelola v2

**Phase 0 revisi · 1 Januari 2027 · Target implementasi**

[Arsitektur dan status](superpowers/specs/2027-01-01-arsitektur-database-kuelola.md) · [Audit dan kriteria penerimaan](fase-0-revisi.md) · [Skema JSON perintah](kontrak/perintah-pesanan.schema.json)

Antarmuka berikut menggantikan bagian terkait pada [kontrak lama](kontrak.md) saat peluncuran v2. Rute tetap di `/api`. Perubahan wajib pada input persetujuan dan status perlu rilis klien dan server yang terkoordinasi. Peta ini mencakup chat web, katalog, DM Instagram lewat Cron, asisten penjual dan dashboard. Nama route target tidak membuktikan route sudah tersedia.

## Aturan bersama

- JSON `snake_case`. ID internal UUID. Kode pelanggan seperti `JL-0042` hanya untuk pencarian dalam lingkup yang berwenang. Tanggal `YYYY-MM-DD` dan jam `HH:mm` dalam WIB. Waktu sesaat RFC 3339 dengan offset. Nominal rupiah integer. Validasi Zod ketat dan tolak field tak dikenal. `?` berarti boleh absen, `null` ditulis eksplisit.
- Sukses HTTP 200 dengan `{"data": ...}` kecuali status yang disebut, unduhan, halaman, pengalihan OAuth dan verifikasi kanal. Galat JSON `{"error":{"code":"versi_berubah","message":"Pesanan sudah berubah. Buka rincian terbaru lalu konfirmasi lagi."}}`. Pesan ringkas dalam bahasa Indonesia. Jangan kirim exception mentah.
- **Penjual.** Sesi Supabase server tervalidasi lewat `ambilTokoSaya()`, lalu cocokkan semua ID dengan toko. Validasi origin untuk perubahan berbasis cookie. Penjual tidak dapat memilih toko lewat body. **Pelanggan.** Slug toko aktif dan sesi chat HttpOnly per toko atau identitas kanal yang dipetakan server. Mode uji ditetapkan server bagi pemilik yang mencoba tokonya sendiri. **Internal.** Hanya server memegang kunci service role dan pemicu. Seluruh keputusan perubahan jadwal setelah persetujuan memerlukan jawaban terstruktur pelanggan dalam chat yang ditautkan ke kode, versi dan waktu baru.
- Untuk seluruh perintah mutasi order, chat yang dapat membuat tindakan, foto, keputusan asisten, dan refund, kirim `Idempotency-Key` berupa UUID per aksi logis. Retry memakai kunci sama. DM memakai ID pesan eksternal dan jenis tindakan. Proses terjadwal memakai ID pekerjaan. Autentikasi ulang sebelum membaca hasil. Input sama mengembalikan referensi hasil terdahulu tanpa efek tambahan. Input berbeda dengan kunci sama menghasilkan `409 kunci_berbeda`. Simpan sidik masukan normal termasuk versi dan sidik lampiran. Kegagalan sebelum commit boleh dicoba lagi. Lindungi pembuatan sesi pertama dengan cookie yang ditetapkan sebelum pemesanan dan kunci permintaan per toko.
- Semua perubahan pada order yang sudah ada memerlukan `versi` positif. Chat dan tugas sistem membawa versi dari konteks server yang tersimpan. Jangan mencoba ulang persetujuan dengan versi baru tanpa penjual melihat perubahan. ID scope salah selalu 404 sebelum memeriksa versi.

| HTTP | Kode yang harus dikenali klien |
|---|---|
| 400 | `masukan_tidak_valid`, `versi_wajib`, `kunci_wajib` |
| 401 / 403 | `belum_login` / `asal_ditolak` |
| 404 | `tidak_ditemukan` untuk data asing, toko persiapan yang diakses pengunjung luar, token salah, kedaluwarsa atau dicabut, dan pemicu yang tidak sah |
| 409 | `versi_berubah`, `revisi_tertunda`, `kunci_berbeda`, `status_tidak_sesuai`, `harga_berubah`, `stok_kurang`, `tanggal_penuh`, `tanggal_tutup`, `tanggal_terlalu_dekat`, `jam_tidak_sah`, `antar_tidak_tersedia`, `refund_melebihi_dana`, `bukti_sudah_dipakai`, `pesanan_ambigu`, `persiapan_belum_lengkap`, `toko_sudah_aktif`, `email_terpakai` |
| 413 / 415 / 429 | `foto_terlalu_besar` / `format_foto_tidak_sah` / `kuota_habis` dengan Retry-After |
| 500 / 503 | `gangguan` / `layanan_tidak_tersedia`. Bila efek sudah tersimpan, laporkan status pekerjaan melalui pembacaan ulang. |

**Waktu pembayaran di muka.** Produksi 3 jam (10.800 detik), uji cepat 2 menit (120 detik) dari instruksi pertama yang berhasil dikirim. Kembalikan `kedaluwarsa_pada` dari database. Jangan menghitung ulang di klien, model atau Cron. Untuk bukti tepat pada batas, gunakan perbandingan inklusif. Tagihan ulang tidak memperpanjang waktu.

## Produk, akun dan pengaturan

Rute berikut mempertahankan autentikasi, nama properti dan bentuk respons dasar pada kontrak lama kecuali tambahan yang dinyatakan. Semua daftar penjual dibatasi toko sesi. Secara baku, DELETE produk mengubah `aktif=false`. Permintaan eksplisit `?permanen=true` hanya boleh menghapus produk tanpa riwayat pesanan atau reservasi dan mengembalikan `{terhapus:true,id}`.

| Rute | Masukan dan keluaran |
|---|---|
| `POST /api/daftar`, `GET /api/masuk/google`, `GET /api/health` | Pendaftaran `{email,sandi} → {email}`, callback `code,lanjut` hanya menuju halaman internal yang diizinkan, kesehatan `{status,supabase,environment}` tanpa kredensial. |
| `GET /api/toko-saya`, `PATCH /api/toko-saya`, `POST /api/toko-saya/buka` | Kembali `TokoPenjual`. PATCH parsial untuk profil, warna, gaya, logo, sampul, gaya bahasa, `buka_pukul,tutup_pukul,hari_buka,minimal_hari_pesan,kapasitas_harian,cara_bayar,rekening,nama_penerima,ongkir,wilayah_antar,preferensi_push`. Validasi gabungan nilai lama dan baru. Hanya penjual dapat membuka toko siap berdasarkan `hitungKemajuan`. |
| `POST /api/toko-saya/qris`, `POST /api/toko-saya/logo`, `POST /api/toko-saya/sampul` | Multipart `foto`, simpan hasil server, kembali `TokoPenjual`. Logo dan sampul hanya merujuk objek foto toko yang sah. |
| `GET /api/produk`, `POST /api/produk`, `PATCH /api/produk/[id]`, `DELETE /api/produk/[id]`, `POST /api/produk/[id]/foto` | Daftar `ProdukPenjual[]` atau satu `ProdukPenjual`. Nama, harga, satuan (maksimal 20 karakter), stok fisik, cara jual, deskripsi, detail wajib, aktif dan urutan. Foto via multipart. Paparkan `stok_ditahan,stok_tersedia` sebagai hasil hitung. |
| `GET /api/pengetahuan`, `PUT /api/pengetahuan`, `DELETE /api/pengetahuan/[id]` | Daftar atau satu aturan. PUT `{topik,isi}`. |
| `GET /api/tanggal-tutup`, `POST /api/tanggal-tutup`, `DELETE /api/tanggal-tutup?tanggal=` | Daftar atau satu tanggal. POST `{tanggal,alasan?}`. Peringatkan pemilik tentang order yang terdampak, jangan membatalkan sepihak. |
| `GET /api/pendamping`, `POST /api/pendamping` | POST `{pesan}`. Kembali `Pendampingan`. Toko persiapan memakai pendamping, toko aktif memakai asisten penjual. |

`TokoPenjual` hanya mencakup profil, jadwal, konfigurasi di atas, `id,slug,status,qris_url,instagram_terhubung` dan kemajuan. Sambungan Instagram dikelola server untuk MVP. Jangan kirim kunci atau token ke klien. `preferensi_push` memuat boolean per kategori `pesanan,percakapan,pembayaran,refund`. Baku aktif untuk langganan aktif. Tarif MVP tetap per toko. Tarif jarak menunggu implementasi terpisah.

Jadwal terstruktur menerima `hari_buka` berupa angka unik 0 (Minggu) sampai 6 (Sabtu) serta `buka_pukul` dan `tutup_pukul` dalam format HH:mm. Kedua jam harus lengkap dan berurutan atau sama-sama null. Saat jadwal terstruktur diubah, server menyusun ulang `jam_buka` untuk formulir lama. Formulir lama tetap dapat menulis teks jam buka.

## Pesanan pelanggan

| Rute | Perilaku |
|---|---|
| `GET /api/toko/[slug]` | Katalog publik toko aktif dengan profil, jam, jadwal, cara terima, ongkir, wilayah dan produk aktif menurut urutan lalu nama. Jika `ongkir=null`, daftar `cara_terima` hanya berisi `ambil`. Nilai nol berarti pengantaran gratis. `stok` publik = jumlah tersedia. Sembunyikan kredensial, tujuan bayar, pembeli lain dan data internal. |
| `GET /api/toko/[slug]/chat`, `POST /api/toko/[slug]/chat` | POST `{pesan}` 1–1000 karakter setelah trim. Kembali `PesanPublik[]` sesi ini dengan `id,arah,isi,dibuat_pada`. Jika pekerjaan tertunda, gunakan 202 dengan bentuk yang sama lalu GET ulang. |
| `POST /api/toko/[slug]/pesan` | `MasukanPesanan` terkonfirmasi dari katalog. Buat atau ajukan pesanan secara atomik, kembali `{diajukan:true,kode,versi,status:"menunggu"}`. Tampilkan ringkasan di chat tanpa instruksi pembayaran. |
| `POST /api/toko/[slug]/chat/foto` | Multipart `foto`, `kode?`. Kaitkan hanya ke order sesi sendiri. Jika beberapa tagihan cocok, simpan bukti belum terikat dalam inbox privat, minta kode melalui chat. Kembali 202 `PesanPublik[]` setelah tersimpan. Nilai foto diproses di belakang layar. |
| `GET /api/whatsapp/webhook`, `POST /api/whatsapp/webhook` | Pertahankan kompatibilitas kanal WhatsApp yang sudah ada, verifikasi tanda tangan dan simpan ID pesan sebelum mengakui penerimaan. Tidak ada webhook Instagram. |

`MasukanPesanan` memuat `item` 1–30 baris, tiap baris `produk_id`, `jumlah` 1–1000 dan `detail` berupa 0–20 pasang `{nama,isi}` unik. Sertakan `tanggal_ambil, jam_ambil, cara_terima`, `alamat_antar` hanya saat antar, `catatan?` maksimal 500 karakter dan `total_dikonfirmasi` untuk membandingkan nilai terakhir yang dilihat pelanggan. Server menghitung ulang total dari database. Selisih meminta konfirmasi ulang. Contoh dua kue Rp50.000 dengan ongkir Rp10.000.

```json
{
  "item": [{"produk_id":"e7c640d1-a190-4d5b-b83f-cd68ac1c48c6","jumlah":2,"detail":[]}],
  "tanggal_ambil":"2027-01-05",
  "jam_ambil":"16:00",
  "cara_terima":"antar",
  "alamat_antar":"Jalan Contoh 7, Dramaga",
  "total_dikonfirmasi":110000
}
```

## Dashboard dan perintah penjual

- `GET /api/pesanan?status=&tanggal=` → `PesananRingkas[]`, tanpa draf. `GET /api/pesanan/jadwal?dari=&sampai=` → `PesananTerjadwal[]`, tanpa kanal uji. `GET /api/pesanan/[id]` → `PesananDetail`.
- `PesananRingkas` berisi `id,kode,versi,status,tanggal_ambil,jam_ambil,cara_terima,ongkir,total,jumlah_item,pelanggan:{id,nama,kanal},pembayaran`. `PesananTerjadwal` menambahkan alamat untuk antar, catatan dan daftar item. `PesananDetail` menambahkan kasus terbuka, bukti, refund, reservasi, pesan, jejak tersaring dan usul revisi. Item memuat `produk_id,nama_produk,harga_satuan,jumlah,cara_jual,detail`. Jangan mengembalikan seluruh row SQL.
- `pembayaran` bernilai null sebelum diterima. Setelah itu berisi `metode,status,nominal,instruksi_terkirim_pada,kedaluwarsa_pada,lunas_pada,percobaan`. Waktu yang belum ada bernilai null. `percobaan` menghitung hasil tidak cocok. Bukti dan refund menampilkan status, ID, nominal bila relevan, temuan tersaring dan URL privat sementara untuk pemilik.
- Nilai `status` pesanan adalah `draf, menunggu, disetujui, diproses, siap_diambil, siap_dikirim, selesai, ditolak, dibatalkan`. Nilai status pembayaran adalah `belum_ditagih, menunggu_bayar, memeriksa, perlu_cek, bukti_cocok, saat_serah, lunas, kedaluwarsa, dibatalkan`.

Semua tindakan pada tabel berikut menggunakan `POST /api/pesanan/[id]/` diikuti akhiran yang tercantum. Masukan harus cocok dengan [skema perintah](kontrak/perintah-pesanan.schema.json) sesuai nama aksi. Kecuali dinyatakan lain, balas `PesananDetail` setelah commit. Pengiriman eksternal masih dapat berstatus tertunda.

| Akhiran | Body JSON atau multipart | Syarat dan akibat |
|---|---|---|
| `setujui` | `{versi}` | Menunggu, tanpa usul terbuka. Kunci versi dan stok. Antrekan pelacakan serta instruksi khusus di muka. |
| `tolak` | `{versi,alasan}` | Hanya menunggu. Kirim alasan kepada pelanggan. |
| `kirim-instruksi` | `{versi}` | Ulangi pengiriman di muka setelah rekonsiliasi. Tidak membuat tenggat baru. |
| `kaitkan-bukti` | `{versi,pesan_id,keputusan,alasan}` | `kaitkan/keluarkan` untuk satu kandidat sah milik pelanggan yang sama. Kunci seluruh kandidat, validasi versi pilihan dan keterkaitan terkini. Jangan memindahkan bukti yang sudah terkait. |
| `periksa-bukti` | `{versi,bukti_id,keputusan,alasan}` | `terima/tolak` untuk bukti pada kasus manual yang masih memiliki reservasi. Terima memulai produksi. Tolak tetap di pemeriksaan manual sampai diputuskan batal atau bukti sah diterima. |
| `siap` | `{versi}` | Hanya dari diproses. Server memilih siap diambil atau siap dikirim. |
| `sengketa` | `{versi,keputusan,alasan}` | `buka/tutup` untuk sengketa dana. Tindakan penjual mencatat alasan serta mengaktifkan atau mengangkat blokir penyelesaian. Tidak mengubah status lunas atau memulai produksi otomatis. |
| `selesai` | `{versi}` | Hanya dari status siap yang sesuai. Tindakan eksplisit penjual saat serah terima mencatat lunas dan omzet serta menerbitkan nota. |
| `pembatalan` | `{versi,keputusan,alasan,...}` | `tolak` menutup permintaan, `jadwal_ulang` perlu `tanggal_ambil,jam_ambil,pesan_persetujuan_id` dari persetujuan pembeli untuk versi itu, `batalkan` perlu `dana_diterima,nominal_refund` termasuk nol. Batalkan order aktif, lepas alokasi dan buat refund tertunda jika nominal positif. |
| `refund` | `{versi,nominal,alasan,dana_diterima}` | Untuk komplain setelah selesai atau dana terkonfirmasi pada order telanjur batal. Catat kewajiban refund dan validasi sisa dana. |
| `refund/[refundId]/bukti` | multipart `versi,transfer_pada,foto` | Pemilik mengonfirmasi transfer aktual, bukti wajib, waktu tidak boleh di masa depan. Kembali detail terbaru dan antrekan pemberitahuan. |
| `refund/[refundId]/batal` | `{versi,alasan}` | Batalkan kewajiban tertunda sebelum transfer. Kunci dana yang sudah diakui, simpan riwayat. |
| `kirim-nota` | `{versi,terbit_ulang}` | Hanya selesai dan lunas. `false` mengirim ulang akses yang masih berlaku, `true` mencabut tautan lama dan membuat akses baru. Tidak membuat penjualan baru. |

`uang-belum-masuk` pada branch teman digantikan oleh penanganan kasus manual melalui `periksa-bukti`, `sengketa` dan `pembatalan`. Jika penjual melaporkan masalah dana sesudah AI memulai produksi, buat kasus sengketa dan hentikan penyelesaian sampai ada keputusan penjual. Klien lama tidak boleh menurunkan status lewat jalur lama. Sengketa yang masih dibuka juga menunda pembersihan.

### Contoh hasil operasional

Penjual menyetujui versi 3. Respons di bawah adalah cuplikan detail setelah proses pengiriman berhasil. Waktu berasal dari backend. Nilai dalam respons pertama bisa masih null jika pengiriman belum berhasil.

```json
{
  "kode": "JL-0042",
  "versi": 5,
  "status": "disetujui",
  "pembayaran": {
    "metode": "di_muka",
    "nominal": 110000,
    "status": "menunggu_bayar",
    "instruksi_terkirim_pada": "2027-01-02T08:05:00+07:00",
    "kedaluwarsa_pada": "2027-01-02T11:05:00+07:00",
    "lunas_pada": null,
    "percobaan": 0
  }
}
```

## Percakapan, notifikasi dan laporan

| Rute | Kontrak |
|---|---|
| `GET /api/percakapan?perlu_dibalas=true` | `Percakapan[]` toko sesi, meliputi `pelanggan, pesan, mode_percakapan, manual_sampai`. |
| `POST /api/percakapan/[pelangganId]/balas` | `{isi}` → `Percakapan`. Penjual mengambil alih hanya pelanggan ini. Balasan pertama dan berikutnya mengatur ulang batas manual. |
| `POST /api/notifikasi`, `DELETE /api/notifikasi` | Langganan perangkat `{endpoint,p256dh,auth}` atau hapus `{endpoint}` milik toko. Kembali `{nyala}`. |
| `GET /api/notifikasi?filter=&cursor=` | `filter=semua/belum_dibaca/perlu_tindakan`. Kembali `{item:[{id,kategori,pesanan_id,pelanggan_id,dibaca_pada,perlu_tindakan,selesai_pada,dibuat_pada}],cursor_berikutnya}`, halaman 30 baris menurut waktu dan ID menurun. |
| `POST /api/notifikasi/[id]/baca` | Body kosong, kembali `{id,dibaca_pada}`. Tindakan bisnis terkait menutup penanda perlu tindakan. Membaca saja tidak menutupnya. |
| `GET /api/ringkasan?dari=&sampai=` | WIB, tanggal awal dan akhir inklusif. `{total_penjualan,jumlah_pesanan,harian:[{tanggal,total,jumlah_pesanan}],terlaris:[{produk_id,nama_produk,jumlah}]}`. Nilai penjualan bersih bisa negatif, hitung menurut tanggal mutasi. |

## Dokumen publik

- `GET /lacak/[token]` hanya membaca kode, toko, status, jadwal, cara terima, rincian harga dan total sejak persetujuan. Sembunyikan alamat pribadi, foto, ID internal, rekening dan jejak. Tidak ada aksi mutasi. Akses nota hanya saat selesai dan hak nota masih berlaku.
- `GET /nota/[token]` dan `GET /nota/[token]/pdf` memakai token nota yang sama, syarat selesai dan lunas. PDF dibuat saat diminta, dengan `Content-Type: application/pdf`. Cantumkan status refund terbaru tanpa mengubah total asli. Jika kanal tidak dapat mengirim nota, pelanggan tetap bisa membukanya lewat pelacakan selama masa izin.
- Keputusan teknis untuk akses pelacakan adalah berlaku selama order aktif dan 30 hari setelah status akhir (2 menit uji). Untuk nota hitung 30 hari sejak terbit (2 menit uji). Penerbitan ulang nota tidak memperpanjang akses pelacakan. Token pelacakan sendiri tidak dapat membuat nota baru. Batasi permintaan, gunakan `Cache-Control: private, no-store` dan `Referrer-Policy: no-referrer`. Jangan menyertakan token dalam log atau alat analitik.

## Batas integrasi AI, server dan Cron

- `jalankanAgen` membaca konteks toko dan pesan. `cek_stok` mengembalikan ketersediaan setelah reservasi. `cek_tanggal` memasukkan slot aktif. `simpan_draf` memanggil transaksi dengan seluruh item, `ajukan_pesanan` memerlukan persetujuan pelanggan dan tidak menghasilkan tagihan. `ajukanLangsung` memakai perintah yang sama. Hasil alat mengembalikan kode, status dan versi.
- Tambah `usul_revisi(kode,versi,rincian) → {revisi_id,versi,total}` dan `jawab_revisi(revisi_id,versi,keputusan)` dengan `terima/buang` sesudah jawaban nyata pembeli. `batalkan_pesanan(kode,versi)` wajib konfirmasi pembeli. Jika sudah ada bukti atau masuk produksi, buka kasus penjual. `teruskan_ke_pemilik` mengirim satu pemberitahuan akhir lalu diam sampai dibalas. Foto tetap dicatat pada masa manual.
- Pendamping hanya menulis persiapan. Asisten penjual memanggil `putuskan_pesanan(kode,versi,keputusan,alasan?)` untuk `terima/tolak/siap/selesai` melalui layanan penjual yang sama. Wajib perintah eksplisit penjual dengan kode dan tindakan atau tombol konfirmasi yang terikat versi. Chat pelanggan tidak dapat bertindak untuk penjual. Jangan izinkan agen merekam transfer refund.
- Semua mutasi melewati RPC v2 di server. Kelompok perintah minimal adalah `simpan_draf_v2, ajukan_pesanan_v2, revisi_pesanan_v2, setujui_pesanan_v2, catat_instruksi_v2, terima_bukti_v2, nilai_bukti_v2, putuskan_pesanan_v2, catat_refund_v2, kedaluwarsakan_v2`. Input internal terdiri atas toko dan aktor tervalidasi, kunci operasi, ID dan versi bila ada, serta argumen perintah tervalidasi. Kembalikan ID, versi dan status atau kode galat domain. Tidak mengekspos kunci server dalam DTO.
- `POST /api/pemicu` hanya dari penjadwal dengan header `x-pemicu` tervalidasi. Respons 200 `{data:{berjalan:true}}` berarti tugas diterima. Pantau keberhasilan tiap pekerjaan terpisah. Jadwalkan lewat Supabase Cron tiap 10 detik. Kunci pekerja per akun dengan masa sewa, paginasi sampai kursor, simpan ID sebelum memajukan kursor dan abaikan pesan keluar. Simpan waktu asli DM ke `waktu_kanal`. Nonaktifkan pemanggilan `/api/instagram/periksa` dari browser, lalu pensiunkan rute itu setelah peralihan. Tidak ada webhook Instagram.
- Pekerja lain menangani tagihan, timeout, pengingat, ringkasan, retensi dan pengiriman ulang dari antrean. Tiap pekerjaan diklaim atomik, batas waktu sewa, percobaan ulang terbatas dengan jeda bertambah dan eskalasi jika gagal. Proses AI memakai Gemini lalu Groq jika mampu menangani masukan. Jika keduanya gagal, teruskan ke penjual dan cegah pengiriman balasan ganda. Verifikasi ulang mode percakapan sebelum membalas.
