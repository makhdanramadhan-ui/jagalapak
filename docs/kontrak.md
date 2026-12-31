# Kontrak bersama

Acuan tunggal untuk nama tabel, status, fungsi, dan endpoint. Pakai nama persis seperti yang tertulis. Kalau ada yang perlu diubah, ubah file ini dulu lewat PR dan kabari tim sebelum mengubah kode.

## Produk

Satu website untuk banyak penjual kue rumahan. Penjual mendaftar, lalu **agen pendamping** mewawancarainya sampai profil toko, produk, dan aturannya terisi. Setelah penjual memeriksa dan membuka tokonya, **agen toko** melayani pelanggan lewat chat dan menyusun pesanan. Penjual yang memutuskan pesanan diterima atau ditolak.

Dua keputusan selalu di tangan penjual: **membuka toko** dan **memutuskan pesanan**. Tidak ada alat untuk membuka toko. Asisten owner bisa memproses pesanan hanya kalau pesan terakhir penjual menyebut kode dan perintahnya, contoh "Terima JL-0042". Syarat ini diperiksa kode, bukan model.

## Penjual awam

Anggap penjual tidak mengerti teknologi sama sekali. Aturan ini berlaku untuk semua layar penjual dan semua balasan agen pendamping.

- Satu layar satu tujuan, satu pesan satu pertanyaan.
- Pakai bahasa sehari-hari. "Sehari sanggup bikin berapa pesanan?", bukan "Atur kapasitas produksi".
- Setiap pertanyaan punya contoh jawaban atau tombol pilihan.
- Penjual boleh menjawab tidak tahu, melewati, atau berhenti dan melanjutkan besok dari langkah terakhir.
- Pesan gagal menjelaskan apa yang harus dilakukan, tanpa kode error dan istilah teknis.
- Penjual tidak pernah melihat kata seperti token, webhook, API, atau slug.

## Aturan umum

- Satu akun memiliki satu toko. Baris `toko` dibuat otomatis oleh trigger saat akun terdaftar.
- Semua data milik toko dibatasi `toko_id`. Penjual A tidak boleh bisa membaca atau mengubah data penjual B, termasuk dengan menebak `id`.
- `toko_id` dan `pelanggan_id` selalu ditentukan server dari sesi login, alamat toko, atau nomor WhatsApp. Tidak pernah dari body permintaan atau dari model.
- Field JSON memakai `snake_case`, sama dengan nama kolom.
- Uang berupa bilangan bulat rupiah. `25000` ditampilkan sebagai `Rp25.000`.
- `date` ditulis `YYYY-MM-DD` menurut WIB (`Asia/Jakarta`). `timestamptz` ditulis ISO 8601.
- Semua `id` berupa UUID.
- Tipe TypeScript bersama ada di `lib/tipe.ts`. Impor dari sana, jangan didefinisikan ulang.

## Langkah persiapan toko

| Urutan | Kunci | Selesai kalau | Boleh dilewati |
| --- | --- | --- | :---: |
| 1 | `nama` | `toko.nama` terisi | Tidak |
| 2 | `produk` | Ada minimal satu produk aktif | Tidak |
| 3 | `foto` | Semua produk aktif punya foto | Ya |
| 4 | `jadwal` | `toko.minimal_hari_pesan` terisi | Tidak |
| 5 | `bayar` | `toko.cara_bayar` terisi | Ya |
| 6 | `aturan` | Ada minimal satu baris `pengetahuan` | Ya |
| 7 | `coba` | Ada pesanan dari kanal `uji` yang sudah diajukan | Ya |

Setelah itu penjual melihat halaman periksa dan menekan **Buka toko**. Tombol itu aktif kalau semua langkah yang tidak boleh dilewati sudah selesai.

`toko.status` berubah dari `persiapan` ke `aktif` dan tidak kembali. Selama `persiapan`, katalog dan chat hanya bisa dibuka penjualnya sendiri. Setelah `aktif`, `POST /api/pendamping` dilayani asisten owner (lihat Alat asisten owner), bukan lagi agen pendamping.

## Status pesanan

```mermaid
stateDiagram-v2
    [*] --> draf: agen menyusun
    draf --> menunggu: pelanggan setuju
    draf --> dibatalkan: pelanggan batal
    menunggu --> dibatalkan: pelanggan batal
    menunggu --> disetujui: penjual menerima
    menunggu --> ditolak: penjual menolak
    disetujui --> selesai: pesanan diambil
```

- Perpindahan status di luar diagram ditolak dengan `409 status_tidak_sesuai`.
- Satu pelanggan hanya punya satu `draf`. Menyimpan draf lagi berarti mengganti isi draf yang ada.
- Setiap pesanan punya `tanggal_ambil`, `jam_ambil`, dan `cara_terima`. Kolomnya dipakai juga untuk waktu antar. Satu pesanan boleh berisi kue siap dan kue pre-order sekaligus.
- Pesanan dari kanal `uji` tidak memotong stok, tidak dihitung ke kapasitas, dan tidak masuk ringkasan.

### Kue siap dan pre-order

| | `siap` | `preorder` |
| --- | --- | --- |
| Contoh | Brownies di etalase | Kue ulang tahun |
| Pembatas | `produk.stok` | Tanggal ambil |
| Saat penjual menerima | Stok dipotong | Stok tidak disentuh |

Tanggal ambil untuk pesanan yang berisi kue `preorder` harus:

1. minimal `toko.minimal_hari_pesan` hari dari hari ini,
2. tidak ada di `tanggal_tutup`,
3. belum mencapai `toko.kapasitas_harian`, dihitung dari pesanan `disetujui` dan `selesai` di tanggal itu yang berisi kue `preorder`.

Pesanan yang hanya berisi kue `siap` cukup memenuhi aturan nomor 2, dan tanggalnya tidak boleh sudah lewat.

Untuk toko `di_muka`, stok kue `siap` ditahan sejak pesanan `menunggu`. Pembeli lain hanya melihat sisanya, dan database menolak pengajuan yang melebihi sisa itu. Pesanan tanpa bukti sama sekali batal otomatis 3 jam setelah diajukan. Pesanan yang pernah mengirim bukti tidak pernah batal otomatis.

Ketiganya diperiksa saat draf disimpan dan saat diajukan. Saat penjual menerima, yang diperiksa ulang adalah status, stok, dan kapasitas, dalam satu transaksi database. Kalau salah satunya gagal, tidak ada yang berubah.

## Tabel

Semua kolom wajib diisi kecuali yang ditandai `null`.

### `toko`

| Kolom | Tipe | Catatan |
| --- | --- | --- |
| `id` | uuid | |
| `pemilik_id` | uuid | Akun Supabase, unik |
| `nama` | text, null | Kosong sampai langkah `nama` selesai |
| `slug` | text, null | Unik, dibuat server dari `nama`, tidak berubah lagi setelah toko `aktif` |
| `deskripsi` | text | Boleh string kosong |
| `alamat` | text | Boleh string kosong |
| `jam_buka` | text | Contoh "Senin-Sabtu, 08.00-17.00". Hari yang tidak disebut dianggap tutup untuk tanggal ambil, dibaca `lib/agen/hari-buka.ts` |
| `gaya_bahasa` | text | `santai` atau `sopan` |
| `warna` | text | `cokelat`, `merah`, `hijau`, atau `biru` |
| `minimal_hari_pesan` | integer, null | Minimal 0 |
| `kapasitas_harian` | integer, null | Jumlah pesanan pre-order per hari, `null` berarti tanpa batas |
| `status` | text | `persiapan` atau `aktif` |
| `langkah_dilewati` | text[] | Kunci langkah yang dilewati penjual |
| `wa_phone_number_id` | text, null | Unik, diisi tim untuk toko demo |
| `nomor_whatsapp` | text, null | Untuk tombol pesan di katalog |
| `ig_account_id` | text, null | Unik, ID akun Instagram profesional, diisi tim untuk toko demo |
| `cara_bayar` | text, null | `di_muka` atau `saat_ambil`, `null` berarti belum diatur. `di_muka` butuh `qris_url` atau `rekening` |
| `qris_url` | text, null | Foto QRIS di bucket `foto` |
| `rekening` | text | Satu baris per bank atau e-wallet, contoh `BCA 1234567890 a.n. Siti Aminah`. Dibaca `lib/agen/rekening.ts` |
| `nama_penerima` | text | Nama di QRIS. Bukti pembayaran dicocokkan dengan nama ini dan semua nama di `rekening` |
| `ongkir` | integer, null | `null` berarti tidak mengantar, `0` gratis, selain itu satu ongkir untuk semua alamat |
| `wilayah_antar` | text | Batas antar dalam kalimat penjual, contoh "Paling jauh 5 km" |
| `gaya` | text | `klasik`, `galeri`, atau `ringkas`. Belum dipakai aplikasi |
| `foto_sampul` | text, null | Belum dipakai aplikasi |
| `ongkir_per_km` | boolean | `true` berarti `ongkir` dihitung per kilometer. Belum dipakai aplikasi |
| `jarak_antar_maks_km` | integer, null | Belum dipakai aplikasi |
| `lokasi_lat` | float8, null | Belum dipakai aplikasi |
| `lokasi_lng` | float8, null | Belum dipakai aplikasi |

### `pengetahuan`

Jawaban untuk hal di luar produk dan jadwal: DP, pengiriman, pembatalan, bahan, alergen.

| Kolom | Tipe | Catatan |
| --- | --- | --- |
| `id` | uuid | |
| `toko_id` | uuid | |
| `topik` | text | Unik per toko, contoh "DP" |
| `isi` | text | Contoh "DP 50% setelah pesanan diterima" |

### `produk`

| Kolom | Tipe | Catatan |
| --- | --- | --- |
| `id` | uuid | |
| `toko_id` | uuid | |
| `nama` | text | Ukuran dengan harga berbeda ditulis sebagai produk terpisah |
| `deskripsi` | text | Boleh string kosong |
| `harga` | integer | Minimal 1 |
| `cara_jual` | text | `siap` atau `preorder` |
| `stok` | integer | Minimal 0, diabaikan untuk `preorder` |
| `detail_wajib` | text[] | Yang harus ditanyakan agen, contoh `["rasa", "tulisan di kue"]` |
| `foto_url` | text, null | |
| `aktif` | boolean | `DELETE` mengubahnya menjadi `false`, barisnya tetap ada |
| `urutan` | integer | Belum dipakai aplikasi |

### `pelanggan`

| Kolom | Tipe | Catatan |
| --- | --- | --- |
| `id` | uuid | |
| `toko_id` | uuid | |
| `kanal` | text | `whatsapp`, `instagram`, `web`, atau `uji` |
| `id_kanal` | text | Nomor WhatsApp, ID pengguna Instagram, atau ID sesi, unik bersama `toko_id` dan `kanal` |
| `nama` | text, null | |
| `perlu_dibalas` | boolean | `true` setelah agen meneruskan ke penjual |

`uji` dipakai saat penjual mencoba tokonya sendiri dalam keadaan login.

### `pesan`

| Kolom | Tipe | Catatan |
| --- | --- | --- |
| `id` | uuid | |
| `pelanggan_id` | uuid | |
| `arah` | text | `masuk` atau `keluar` |
| `isi` | text | |
| `wa_message_id` | text, null | Unik, ID pesan dari WhatsApp atau Instagram |
| `status_kirim` | text | `diterima`, `terkirim`, atau `gagal` |
| `dibuat_pada` | timestamptz | |
| `foto_url` | text, null | QRIS yang dikirim bersama pesan keluar |

### `pesanan`

| Kolom | Tipe | Catatan |
| --- | --- | --- |
| `id` | uuid | |
| `toko_id` | uuid | |
| `kode` | text | Unik, contoh `JL-0042` |
| `pelanggan_id` | uuid | |
| `status` | text | Lihat diagram |
| `tanggal_ambil` | date | |
| `total` | integer | Dihitung server |
| `catatan` | text, null | |
| `alasan_tolak` | text, null | Wajib untuk `ditolak` |
| `token_nota` | text | Unik, acak, minimal 128 bit |
| `nota_terkirim` | boolean | |
| `dibuat_pada` | timestamptz | |
| `diputuskan_pada` | timestamptz, null | |
| `jam_ambil` | time, null | WIB, di dalam `jam_buka`. `null` hanya untuk pesanan lama |
| `cara_terima` | text | `ambil` atau `antar` |
| `alamat_antar` | text, null | Wajib untuk `antar` |
| `ongkir` | integer | Disalin dari `toko`, sudah termasuk di `total` |
| `diajukan_pada` | timestamptz, null | Diisi trigger saat pesanan menjadi `menunggu` |
| `tujuan_lat` | float8, null | Belum dipakai aplikasi |
| `tujuan_lng` | float8, null | Belum dipakai aplikasi |
| `jarak_m` | integer, null | Belum dipakai aplikasi |

### `pesanan_item`

| Kolom | Tipe | Catatan |
| --- | --- | --- |
| `id` | uuid | |
| `pesanan_id` | uuid | |
| `produk_id` | uuid | |
| `nama_produk` | text | Disalin dari `produk` |
| `harga_satuan` | integer | Disalin dari `produk` |
| `cara_jual` | text | Disalin dari `produk` |
| `jumlah` | integer | Minimal 1 |
| `detail` | jsonb | Contoh `{ "rasa": "cokelat", "tulisan di kue": "Selamat Rani" }` |

Nama dan harga disalin supaya nota lama tidak berubah saat harga naik. Semua isi `detail_wajib` produk harus ada di `detail`.

### `tanggal_tutup`

| Kolom | Tipe | Catatan |
| --- | --- | --- |
| `toko_id` | uuid | Kunci utama bersama `tanggal` |
| `tanggal` | date | |
| `alasan` | text, null | |

### `pesan_pendamping`

| Kolom | Tipe | Catatan |
| --- | --- | --- |
| `id` | uuid | |
| `toko_id` | uuid | |
| `dari` | text | `penjual` atau `agen` |
| `isi` | text | |
| `pilihan` | text[] | Tombol jawaban, paling banyak 4 |
| `tersimpan` | text[] | Yang baru disimpan, contoh "Brownies, Rp50.000" |
| `dibuat_pada` | timestamptz | |

### `jejak_agen`

| Kolom | Tipe | Catatan |
| --- | --- | --- |
| `id` | uuid | |
| `toko_id` | uuid | |
| `agen` | text | `toko` atau `pendamping` |
| `pelanggan_id` | uuid, null | Kosong untuk `pendamping` |
| `pesanan_id` | uuid, null | |
| `alat` | text | Nama alat agen |
| `masukan` | jsonb | |
| `hasil` | jsonb | |
| `durasi_ms` | integer | |
| `dibuat_pada` | timestamptz | |

### `bukti_bayar`

Satu baris per foto yang dikirim pembeli. Satu pesanan paling banyak punya satu bukti `cocok`, dan foto atau nomor referensi yang sudah `cocok` tidak bisa dipakai lagi di toko yang sama.

| Kolom | Tipe | Catatan |
| --- | --- | --- |
| `id` | uuid | |
| `toko_id` | uuid | |
| `pelanggan_id` | uuid | |
| `pesanan_id` | uuid | |
| `status` | text | `cocok`, `tidak_cocok`, atau `belum_dicek` kalau AI gagal membaca |
| `foto` | text | Jalur di bucket `bukti` |
| `sidik` | text | SHA-256 isi foto |
| `nomor_referensi` | text, null | |
| `temuan` | text[] | Ditampilkan ke penjual sebagai `Label: isi`: nominal, waktu transfer (tanggal dan jam), pengirim, penerima, nomor referensi, dan rekening yang harus dicek. Alasan penolakan ditulis paling atas |
| `dibuat_pada` | timestamptz | |

`cocok` berarti isi foto sesuai tagihan, bukan uangnya sudah masuk. Pesanan tetap `menunggu` sampai penjual menerimanya.

### `langganan_notifikasi`

| Kolom | Tipe | Catatan |
| --- | --- | --- |
| `id` | uuid | |
| `toko_id` | uuid | |
| `endpoint` | text | Unik per perangkat |
| `p256dh` | text | |
| `auth` | text | |
| `dibuat_pada` | timestamptz | |

## Akses database

- RLS aktif di semua tabel. Penjual yang login hanya boleh **membaca** baris milik tokonya. Pengunjung tanpa login tidak boleh membaca tabel apa pun langsung.
- Semua penulisan lewat server dengan service role. Service role melewati RLS, jadi setiap query di server wajib memfilter `toko_id`.
- `ambilTokoSaya()` di `lib/db` mengembalikan toko milik akun yang login, atau gagal dengan `401 belum_login`. Semua endpoint penjual memakainya.
- `pesanan` dan `pelanggan` masuk publikasi Realtime.
- Foto kue dan QRIS disimpan di bucket `foto` yang bisa dibaca publik. Bukti pembayaran disimpan di bucket `bukti` yang tertutup, penjual melihatnya lewat tautan sementara.
- `langganan_notifikasi` hanya bisa dibaca server.

| Fungsi database | Guna |
| --- | --- |
| `setujui_pesanan(p_toko_id uuid, p_pesanan_id uuid)` | Mengunci toko, pesanan, dan produk, memeriksa status, stok, dan kapasitas, memotong stok, lalu mengubah status |
| `pakai_kuota(p_kunci text, p_batas integer, p_jendela_detik integer) returns boolean` | Pembatas permintaan, `false` kalau batas sudah habis |

Kedua fungsi hanya boleh dijalankan service role.

## Alat agen toko

| Alat | Masukan | Hasil |
| --- | --- | --- |
| `cari_produk` | `{ kata_kunci }` | `{ produk: [{ id, nama, deskripsi, harga, cara_jual, stok, detail_wajib }] }` |
| `cek_stok` | `{ produk_id, jumlah }` | `{ cukup, stok }` |
| `cek_tanggal` | `{ tanggal, produk_id: [] }` | `{ bisa, alasan, tanggal_terdekat }` |
| `simpan_draf` | `{ item: [{ produk_id, jumlah, detail }], tanggal_ambil, hari_ambil, jam_ambil, cara_terima, alamat_antar?, catatan? }` | `{ pesanan_id, kode, item, total }` |
| `ajukan_pesanan` | `{ pesanan_id }` | `{ status: "menunggu" }` |
| `batalkan_pesanan` | `{ pesanan_id }` | `{ status: "dibatalkan" }` |
| `teruskan_ke_pemilik` | `{ alasan }` | `{ diteruskan: true }` |

- `alasan` pada `cek_tanggal` berisi `terlalu_dekat`, `tutup`, `penuh`, atau `null`.
- Profil toko, semua `pengetahuan`, tanggal hari ini, dan pesanan terakhir pelanggan itu diberikan server sebagai konteks, jadi tidak perlu alat sendiri.
- Hal yang tidak ada di data toko tidak boleh dijawab dengan tebakan. Agen memakai `teruskan_ke_pemilik`.
- Tidak ada alat untuk menerima pesanan, mengubah harga, atau mengubah stok.

## Alat agen pendamping

| Alat | Masukan | Hasil |
| --- | --- | --- |
| `simpan_profil` | Sebagian dari `{ nama, deskripsi, alamat, jam_buka, gaya_bahasa, warna }` | `{ toko }` |
| `simpan_produk` | `{ produk_id?, nama, harga, cara_jual, stok?, deskripsi?, detail_wajib? }` | `{ produk }` |
| `hapus_produk` | `{ produk_id }` | `{ dihapus: true }` |
| `simpan_jadwal` | `{ hari_buka?, jam?, minimal_hari_pesan, kapasitas_harian }` | `{ toko }` |
| `simpan_pengantaran` | `{ bisa_antar, ongkir?, wilayah? }` | `{ bisa_antar }` |
| `simpan_pengetahuan` | `{ topik, isi }` | `{ pengetahuan }` |
| `lewati_langkah` | `{ langkah }` | `{ kemajuan }` |
| `beri_pilihan` | `{ pilihan: [] }` | `{ ditampilkan: true }` |

- Semua alat kecuali `beri_pilihan` ditolak dengan `toko_sudah_aktif` kalau toko sudah `aktif`.
- Tidak ada alat untuk membuka toko.

## Alat asisten owner

Tombol **Tanya AI** di semua halaman dashboard. Pesanan, kue, aturan, libur, penjualan 30 hari, dan chat yang menunggu dibaca ulang dari database untuk setiap pesan. Riwayat memakai tabel `pesan_pendamping`.

| Alat | Masukan |
| --- | --- |
| `ubah_toko` | Sebagian dari `{ nama, deskripsi, alamat, warna, gaya_bahasa, hari_buka, jam, minimal_hari_pesan, kapasitas_harian, ongkir, wilayah_antar }` |
| `tambah_kue` | `{ nama, harga, cara_jual, stok?, deskripsi?, detail_wajib? }` |
| `ubah_kue` | `{ produk_id, nama?, harga?, stok?, cara_jual?, deskripsi?, detail_wajib?, dijual? }` |
| `atur_libur` | `{ tanggal, hari, libur }` |
| `simpan_aturan` | `{ topik, isi }` |
| `hapus_aturan` | `{ topik }` |
| `putuskan_pesanan` | `{ kode, keputusan, alasan? }`, `keputusan` berisi `terima`, `uang_belum_masuk`, `tolak`, atau `selesai` |
| `beri_pilihan` | `{ pilihan: [] }` |

- `putuskan_pesanan` tanpa perintah langsung dari penjual menampilkan tombol konfirmasi dan tidak mengubah apa pun.
- Nama pembeli, catatan, dan isi chat diperlakukan sebagai data, bukan perintah.

Alat kedua agen yang gagal mengembalikan `{ error: { code, message } }` ke model supaya agen bisa mencari jalan lain. Kodenya memakai daftar di bagian Endpoint.

## Fungsi antarmodul

```ts
type HasilAgen = { balasan: string | null; pesananId?: string };

type KunciLangkah = "nama" | "produk" | "foto" | "jadwal" | "aturan" | "coba";

type Kemajuan = {
  langkah: { kunci: KunciLangkah; selesai: boolean; dilewati: boolean }[];
  berikutnya: KunciLangkah | null;
  siap_dibuka: boolean;
};

type HasilPendamping = { balasan: string; pilihan: string[]; tersimpan: string[] };

jalankanAgen(input: { pelangganId: string; pesan: string }): Promise<HasilAgen>;
jalankanPendamping(input: { tokoId: string; pesan: string }): Promise<HasilPendamping>;
hitungKemajuan(tokoId: string): Promise<Kemajuan>;
kirimPesan(input: { pelangganId: string; isi: string }): Promise<void>;
kirimNota(pesananId: string): Promise<void>;
kirimPenolakan(pesananId: string): Promise<void>;
```

| Fungsi | Diekspor dari |
| --- | --- |
| `jalankanAgen`, `jalankanPendamping`, `hitungKemajuan` | `lib/agen/index.ts` |
| `kirimPesan`, `kirimNota`, `kirimPenolakan` | `lib/whatsapp/index.ts` |

Urutan satu pesan pelanggan:

1. Webhook, `POST /api/instagram/periksa`, atau chat web menyimpan pesan `masuk` ke tabel `pesan`.
2. Pemanggil menjalankan `jalankanAgen`. Fungsi ini tidak menyimpan pesan dan tidak mengirim apa pun.
3. Kalau `balasan` berisi teks, pemanggil menjalankan `kirimPesan`, yang mengirim sekaligus menyimpan pesan `keluar`.

Selama `perlu_dibalas` bernilai `true`, `jalankanAgen` mengembalikan `balasan: null` supaya agen tidak menyela penjual. Nilainya kembali `false` setelah penjual membalas.

Pelanggan dengan kanal `web` dan `uji` memakai fungsi yang sama. Pesannya hanya disimpan ke tabel `pesan`, tidak dikirim ke WhatsApp atau Instagram.

Pembayaran di muka:

1. Setelah pesanan diajukan, balasan agen disertai foto QRIS, semua rekening dan e-wallet, dan totalnya. Rincian itu disusun kode, bukan model.
2. Foto dari pembeli dibaca model, lalu dinilai `nilaiBukti` di `lib/agen/bukti-bayar.ts`: nominal, penerima, tanggal, status berhasil, dan pemakaian ulang.
3. Bukti yang cocok memicu notifikasi ke penjual. Penjual memeriksa uang masuk, lalu menerima pesanan.

`jalankanPendamping` juga tidak menyimpan percakapan. `/api/pendamping` yang menyimpan pesan penjual dan balasannya.

## Endpoint

Sukses: `{ "data": ... }`. Gagal: `{ "error": { "code": "...", "message": "..." } }`. `message` ditulis dalam bahasa yang bisa langsung ditampilkan ke penjual atau pelanggan.

| Kode HTTP | `code` |
| --- | --- |
| 400 | `masukan_tidak_valid` |
| 401 | `belum_login` |
| 404 | `tidak_ditemukan`, termasuk data milik toko lain dan toko yang belum dibuka |
| 409 | `email_terpakai`, `stok_kurang`, `tanggal_terlalu_dekat`, `tanggal_tutup`, `tanggal_penuh`, `status_tidak_sesuai`, `persiapan_belum_lengkap`, `toko_sudah_aktif` |
| 429 | `terlalu_sering` |
| 500 | `gangguan`, untuk kegagalan yang tidak terduga |

### Penjual

| Endpoint | Body | `data` |
| --- | --- | --- |
| `GET /api/toko-saya` | | `Toko` |
| `PATCH /api/toko-saya` | Sebagian dari `nama`, `deskripsi`, `alamat`, `jam_buka`, `gaya_bahasa`, `warna`, `minimal_hari_pesan`, `kapasitas_harian`, `cara_bayar`, `rekening`, `nama_penerima`, `ongkir`, `wilayah_antar` | `Toko` |
| `POST /api/toko-saya/buka` | | `Toko` |
| `GET /api/pendamping` | | `Pendampingan` |
| `POST /api/pendamping` | `{ pesan }` | `Pendampingan` |
| `GET /api/pengetahuan` | | `Pengetahuan[]` |
| `PUT /api/pengetahuan` | `{ topik, isi }` | `Pengetahuan` |
| `DELETE /api/pengetahuan/[id]` | | `Pengetahuan` |
| `GET /api/produk` | | `Produk[]`, termasuk yang nonaktif |
| `POST /api/produk` | Kolom `produk` tanpa `id`, `toko_id`, dan `foto_url` | `Produk` |
| `PATCH /api/produk/[id]` | Sebagian kolom yang sama | `Produk` |
| `DELETE /api/produk/[id]` | | `Produk` |
| `POST /api/produk/[id]/foto` | `multipart/form-data` dengan `foto` | `Produk` |
| `GET /api/pesanan?status=&tanggal=` | | `PesananRingkas[]`, tanpa `draf` |
| `GET /api/pesanan/jadwal?dari=&sampai=` | | `PesananTerjadwal[]`, tanpa pesanan percobaan |
| `GET /api/pesanan/[id]` | | `PesananDetail` |
| `POST /api/pesanan/[id]/setujui` | | `PesananDetail` |
| `POST /api/pesanan/[id]/tolak` | `{ alasan }` | `PesananDetail` |
| `POST /api/pesanan/[id]/uang-belum-masuk` | | `PesananDetail`, tetap `menunggu`. Bukti menjadi `tidak_cocok` dan pembeli diminta mengecek transfernya |
| `POST /api/pesanan/[id]/selesai` | | `PesananDetail` |
| `POST /api/pesanan/[id]/kirim-nota` | | `PesananDetail` |
| `GET /api/percakapan?perlu_dibalas=true` | | `Percakapan[]` |
| `POST /api/percakapan/[pelangganId]/balas` | `{ isi }` | `Percakapan` |
| `POST /api/toko-saya/qris` | `multipart/form-data` dengan `foto` | `Toko` |
| `POST /api/notifikasi` | `{ endpoint, p256dh, auth }` | `{ nyala }` |
| `DELETE /api/notifikasi` | `{ endpoint }` | `{ nyala }` |
| `POST /api/instagram/periksa` | | `{ aktif }`, mengambil DM baru lalu menjalankan agen |
| `GET /api/tanggal-tutup` | | `TanggalTutup[]` |
| `POST /api/tanggal-tutup` | `{ tanggal, alasan }` | `TanggalTutup` |
| `DELETE /api/tanggal-tutup?tanggal=` | | `TanggalTutup` |
| `GET /api/ringkasan?dari=&sampai=` | | `Ringkasan` |

- Filter `tanggal` pada daftar pesanan mengacu ke `tanggal_ambil`.
- Foto berupa JPG, PNG, atau WebP, paling besar 4 MB. Browser mengecilkannya dulu sebelum mengunggah.
- `GET /api/pendamping` untuk toko yang belum pernah chat mengembalikan satu pesan sapaan dari agen.

### Publik

| Endpoint | Body | `data` |
| --- | --- | --- |
| `POST /api/daftar` | `{ email, sandi }` | `{ email }`, akunnya langsung bisa dipakai masuk |
| `GET /api/masuk/google?code=&lanjut=` | | Menyelesaikan login Google, lalu mengalihkan ke `/mulai` atau `/dashboard` |
| `GET /api/toko/[slug]` | | `Katalog` |
| `GET /api/toko/[slug]/chat` | | `Pesan[]` sesi ini |
| `POST /api/toko/[slug]/chat` | `{ pesan }` | `Pesan[]` sesi ini setelah agen membalas |
| `POST /api/toko/[slug]/chat/foto` | `multipart/form-data` dengan `foto` | `Pesan[]` sesi ini setelah bukti diperiksa |
| `POST /api/toko/[slug]/pesan` | `{ item: [{ produk_id, jumlah, detail: [{ nama, isi }] }], tanggal_ambil, jam_ambil, cara_terima, alamat_antar?, catatan? }` | `{ diajukan: true }`, pesanan langsung `menunggu` dan kabarnya muncul di chat sesi ini |
| `POST /api/pemicu` | Header `x-pemicu` | `{ berjalan }`. Dipanggil Supabase tiap 10 detik (`supabase/pemicu.sql`): membalas DM dan membatalkan pesanan telat bayar |
| `GET /api/whatsapp/webhook` | | Verifikasi dari Meta |
| `POST /api/whatsapp/webhook` | Payload Meta | `200` tanpa menunggu agen |

- Selama toko masih `persiapan`, semua endpoint `/api/toko/[slug]` membalas `404` kecuali untuk penjualnya sendiri.
- Penjual yang membuka chat tokonya sendiri tercatat sebagai kanal `uji`, pengunjung lain sebagai `web`.
- Sesi chat web disimpan di cookie `httpOnly`, terpisah per toko.
- Webhook menentukan toko dari `phone_number_id` di payload dan mengikuti format respons Meta, bukan format `data` di atas.

### Halaman

| Alamat | Isi |
| --- | --- |
| `/` | Halaman depan untuk penjual |
| `/daftar`, `/masuk` | Akun penjual |
| `/mulai` | Chat dengan agen pendamping |
| `/mulai/periksa` | Periksa isi toko, lalu buka toko |
| `/dashboard` | Semua layar penjual setelah toko dibuka |
| `/toko/[slug]` | Katalog toko |
| `/toko/[slug]/pesan` | Pesan langsung tanpa chat |
| `/toko/[slug]/chat` | Chat pelanggan dengan agen toko |
| `/nota/[token]` | Nota pesanan |

### Bentuk data

```ts
type Pendampingan = { pesan: PesanPendamping[]; kemajuan: Kemajuan };

type Katalog = {
  toko: Pick<Toko, "nama" | "slug" | "deskripsi" | "alamat" | "jam_buka" | "warna" | "nomor_whatsapp">;
  produk: Produk[];
};

type PesananRingkas = Pesanan & {
  pelanggan: { id: string; nama: string | null; kanal: "whatsapp" | "instagram" | "web" | "uji" };
  jumlah_item: number;
};

type PesananDetail = Pesanan & {
  pelanggan: Pelanggan;
  item: PesananItem[];
  pesan: Pesan[];
  jejak: JejakAgen[];
};

type Percakapan = { pelanggan: Pelanggan; pesan: Pesan[] };

type Ringkasan = {
  total_penjualan: number;
  jumlah_pesanan: number;
  harian: { tanggal: string; total: number; jumlah_pesanan: number }[];
  terlaris: { produk_id: string; nama_produk: string; jumlah: number }[];
};
```

`Toko`, `Pengetahuan`, `Produk`, `Pelanggan`, `Pesan`, `Pesanan`, `PesananItem`, `PesanPendamping`, `JejakAgen`, dan `TanggalTutup` berisi semua kolom tabelnya. `Katalog` hanya memuat produk aktif. Ringkasan hanya menghitung pesanan `disetujui` dan `selesai`, dikelompokkan menurut `diputuskan_pada` dalam WIB.

## Environment variable

| Nama | Dipakai untuk |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Login dan Realtime di browser |
| `SUPABASE_SERVICE_ROLE_KEY` | Akses database dari server |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Model utama |
| `GROQ_API_KEY`, `GROQ_MODEL` | Model cadangan |
| `WA_ACCESS_TOKEN` | Mengirim pesan dari nomor toko demo |
| `WA_APP_SECRET`, `WA_VERIFY_TOKEN` | Memeriksa webhook |
| `IG_ACCESS_TOKEN` | Membaca dan membalas DM akun Instagram toko demo |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Notifikasi ke perangkat penjual |
| `APP_URL` | Tautan nota dan katalog |

Selain yang berawalan `NEXT_PUBLIC_`, semuanya hanya boleh dibaca di server.

## Pembagian folder

| Folder | Pemilik |
| --- | --- |
| `app/daftar`, `app/masuk`, `app/mulai`, `app/dashboard`, `app/layout.tsx`, `app/globals.css`, `components/ui` | Tugas 1, halaman penjual |
| `app/api` selain yang disebut di tugas 3 dan 4, `lib/db`, `lib/tipe.ts`, `supabase`, `package.json`, file konfigurasi, `README.md`, `docs` | Tugas 2, backend |
| `lib/agen`, `app/api/pendamping` | Tugas 3, agen AI |
| `lib/whatsapp`, `app/api/whatsapp`, `app/api/toko/[slug]/chat`, `app/toko`, `app/nota`, `app/page.tsx` | Tugas 4, WhatsApp dan pelanggan |
