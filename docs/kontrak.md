# Kontrak bersama

Acuan tunggal untuk nama tabel, status, fungsi, dan endpoint. Pakai nama persis seperti yang tertulis. Kalau ada yang perlu diubah, ubah file ini dulu lewat PR dan kabari tim sebelum mengubah kode.

## Aturan umum

- Satu instalasi melayani satu toko. Pendaftaran akun ditutup, dan semua akun yang bisa login adalah pemilik.
- Field JSON memakai `snake_case`, sama dengan nama kolom.
- Uang berupa bilangan bulat rupiah. `25000` ditampilkan sebagai `Rp25.000`.
- `date` ditulis `YYYY-MM-DD` menurut WIB (`Asia/Jakarta`). `timestamptz` ditulis ISO 8601.
- Semua `id` berupa UUID.
- Tipe TypeScript bersama ada di `lib/tipe.ts`. Impor dari sana, jangan didefinisikan ulang.

## Status pesanan

```mermaid
stateDiagram-v2
    [*] --> draf: agen menyusun
    draf --> menunggu: pelanggan setuju
    draf --> dibatalkan: pelanggan batal
    menunggu --> dibatalkan: pelanggan batal
    menunggu --> disetujui: pemilik menerima
    menunggu --> ditolak: pemilik menolak
    disetujui --> selesai: pesanan diambil
```

- Perpindahan status di luar diagram ditolak dengan `409 status_tidak_sesuai`.
- `langsung`: stok dipotong saat pemilik menerima, bukan saat draf dibuat.
- `booking`: wajib punya `tanggal_ambil` dan tidak memotong stok.
- Satu pelanggan hanya punya satu `draf`. Menyimpan draf lagi berarti mengganti isi draf yang ada.
- Pemeriksaan status, pemotongan stok, dan perubahan status berjalan dalam satu transaksi database. Kalau stok kurang, tidak ada yang berubah.

## Tabel

Semua kolom wajib diisi kecuali yang ditandai `null`.

### `produk`

| Kolom | Tipe | Catatan |
| --- | --- | --- |
| `id` | uuid | |
| `nama` | text | |
| `deskripsi` | text | Boleh string kosong |
| `kategori` | text | |
| `harga` | integer | Minimal 0 |
| `stok` | integer | Minimal 0 |
| `foto_url` | text, null | |
| `aktif` | boolean | `DELETE` mengubahnya menjadi `false`, barisnya tetap ada |

### `pelanggan`

| Kolom | Tipe | Catatan |
| --- | --- | --- |
| `id` | uuid | |
| `kanal` | text | `whatsapp` atau `simulator` |
| `id_kanal` | text | Nomor WhatsApp atau ID sesi, unik bersama `kanal` |
| `nama` | text, null | |
| `perlu_dibalas` | boolean | `true` setelah agen meneruskan ke pemilik |

### `pesan`

| Kolom | Tipe | Catatan |
| --- | --- | --- |
| `id` | uuid | |
| `pelanggan_id` | uuid | |
| `arah` | text | `masuk` atau `keluar` |
| `isi` | text | |
| `wa_message_id` | text, null | Unik |
| `status_kirim` | text | `diterima`, `terkirim`, atau `gagal` |
| `dibuat_pada` | timestamptz | |

### `pesanan`

| Kolom | Tipe | Catatan |
| --- | --- | --- |
| `id` | uuid | |
| `kode` | text | Unik, contoh `JL-0042` |
| `pelanggan_id` | uuid | |
| `jenis` | text | `langsung` atau `booking` |
| `status` | text | Lihat diagram |
| `tanggal_ambil` | date, null | Wajib untuk `booking` |
| `total` | integer | Dihitung server |
| `catatan` | text, null | |
| `alasan_tolak` | text, null | Wajib untuk `ditolak` |
| `token_nota` | text | Unik, acak, minimal 128 bit |
| `nota_terkirim` | boolean | |
| `dibuat_pada` | timestamptz | |
| `diputuskan_pada` | timestamptz, null | |

### `pesanan_item`

| Kolom | Tipe | Catatan |
| --- | --- | --- |
| `id` | uuid | |
| `pesanan_id` | uuid | |
| `produk_id` | uuid | |
| `nama_produk` | text | Disalin dari `produk` |
| `harga_satuan` | integer | Disalin dari `produk` |
| `jumlah` | integer | Minimal 1 |

Nama dan harga disalin supaya nota lama tidak berubah saat harga naik.

### `tanggal_tutup`

| Kolom | Tipe |
| --- | --- |
| `tanggal` | date, kunci utama |
| `alasan` | text, null |

### `jejak_agen`

| Kolom | Tipe | Catatan |
| --- | --- | --- |
| `id` | uuid | |
| `pelanggan_id` | uuid | |
| `pesanan_id` | uuid, null | |
| `alat` | text | Nama alat agen |
| `masukan` | jsonb | |
| `hasil` | jsonb | |
| `durasi_ms` | integer | |
| `dibuat_pada` | timestamptz | |

## Fungsi database

| Fungsi | Guna |
| --- | --- |
| `setujui_pesanan(p_pesanan_id uuid)` | Mengunci pesanan dan produk, memeriksa status dan stok, memotong stok, lalu mengubah status |
| `pakai_kuota(p_kunci text, p_batas integer, p_jendela_detik integer) returns boolean` | Pembatas permintaan, `false` kalau batas sudah habis |

## Alat agen

| Alat | Masukan | Hasil |
| --- | --- | --- |
| `cari_produk` | `{ kata_kunci }` | `{ produk: [{ id, nama, deskripsi, harga, stok }] }` |
| `cek_stok` | `{ produk_id, jumlah }` | `{ cukup, stok }` |
| `cek_jadwal_booking` | `{ tanggal }` | `{ tutup, alasan, jumlah_booking }` |
| `simpan_draf` | `{ jenis, item: [{ produk_id, jumlah }], tanggal_ambil, catatan }` | `{ pesanan_id, kode, item, total }` |
| `ajukan_pesanan` | `{ pesanan_id }` | `{ status: "menunggu" }` |
| `batalkan_pesanan` | `{ pesanan_id }` | `{ status: "dibatalkan" }` |
| `teruskan_ke_pemilik` | `{ alasan }` | `{ diteruskan: true }` |

- Alat yang gagal mengembalikan `{ error: { code, message } }` ke model supaya agen bisa mencari jalan lain.
- `pelanggan_id` diisi server dari percakapan yang sedang berjalan, tidak pernah dari model. Agen hanya bisa membuka pesanan milik pelanggan itu.
- Tidak ada alat untuk menerima pesanan, mengubah harga, atau mengubah stok. Jangan ditambahkan.

## Fungsi antarmodul

```ts
type HasilAgen = { balasan: string | null; pesananId?: string };

jalankanAgen(input: { pelangganId: string; pesan: string }): Promise<HasilAgen>;
kirimPesan(input: { pelangganId: string; isi: string }): Promise<void>;
kirimNota(pesananId: string): Promise<void>;
kirimPenolakan(pesananId: string): Promise<void>;
```

| Fungsi | Diekspor dari |
| --- | --- |
| `jalankanAgen` | `lib/agen/index.ts` |
| `kirimPesan`, `kirimNota`, `kirimPenolakan` | `lib/whatsapp/index.ts` |

Urutan satu pesan masuk:

1. Webhook atau `/api/coba` menyimpan pesan `masuk` ke tabel `pesan`.
2. Pemanggil menjalankan `jalankanAgen`. Fungsi ini tidak menyimpan pesan dan tidak mengirim apa pun.
3. Kalau `balasan` berisi teks, pemanggil menjalankan `kirimPesan`, yang mengirim sekaligus menyimpan pesan `keluar`.

Selama `perlu_dibalas` bernilai `true`, `jalankanAgen` mengembalikan `balasan: null` supaya agen tidak menyela pemilik. Nilainya kembali `false` setelah pemilik membalas.

Pelanggan dengan kanal `simulator` memakai fungsi yang sama. Pesannya hanya disimpan ke tabel `pesan`, tidak dikirim ke WhatsApp.

## Endpoint

Sukses: `{ "data": ... }`. Gagal: `{ "error": { "code": "...", "message": "..." } }`.

| Kode HTTP | `code` |
| --- | --- |
| 400 | `masukan_tidak_valid` |
| 401 | `belum_login` |
| 404 | `tidak_ditemukan` |
| 409 | `stok_kurang`, `status_tidak_sesuai` |
| 429 | `terlalu_sering` |

### Pemilik

| Endpoint | Body | `data` |
| --- | --- | --- |
| `GET /api/produk` | | `Produk[]`, termasuk yang nonaktif |
| `POST /api/produk` | Kolom `produk` tanpa `id` | `Produk` |
| `PATCH /api/produk/[id]` | Sebagian kolom `produk` | `Produk` |
| `DELETE /api/produk/[id]` | | `Produk` |
| `GET /api/pesanan?status=&jenis=&tanggal=` | | `PesananRingkas[]`, tanpa `draf` |
| `GET /api/pesanan/[id]` | | `PesananDetail` |
| `POST /api/pesanan/[id]/setujui` | | `PesananDetail` |
| `POST /api/pesanan/[id]/tolak` | `{ alasan }` | `PesananDetail` |
| `POST /api/pesanan/[id]/selesai` | | `PesananDetail` |
| `POST /api/pesanan/[id]/kirim-nota` | | `PesananDetail` |
| `GET /api/percakapan?perlu_dibalas=true` | | `Percakapan[]` |
| `POST /api/percakapan/[pelangganId]/balas` | `{ isi }` | `Percakapan` |
| `GET /api/tanggal-tutup` | | `TanggalTutup[]` |
| `POST /api/tanggal-tutup` | `{ tanggal, alasan }` | `TanggalTutup` |
| `DELETE /api/tanggal-tutup?tanggal=` | | `TanggalTutup` |
| `GET /api/ringkasan?dari=&sampai=` | | `Ringkasan` |

Filter `tanggal` pada daftar pesanan mengacu ke `tanggal_ambil`.

### Publik

| Endpoint | Body | `data` |
| --- | --- | --- |
| `GET /api/katalog` | | `Produk[]` yang aktif |
| `GET /api/coba` | | `Pesan[]` sesi ini |
| `POST /api/coba` | `{ pesan }` | `Pesan[]` sesi ini setelah agen membalas |
| `GET /api/whatsapp/webhook` | | Verifikasi dari Meta |
| `POST /api/whatsapp/webhook` | Payload Meta | `200` tanpa menunggu agen |

Sesi simulator disimpan di cookie `httpOnly`. Endpoint webhook mengikuti format respons Meta, bukan format `data` di atas.

### Bentuk data

```ts
type PesananRingkas = Pesanan & {
  pelanggan: { id: string; nama: string | null; kanal: "whatsapp" | "simulator" };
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

`Produk`, `Pelanggan`, `Pesan`, `Pesanan`, `PesananItem`, `JejakAgen`, dan `TanggalTutup` berisi semua kolom tabelnya. Ringkasan hanya menghitung pesanan `disetujui` dan `selesai`, dikelompokkan menurut `diputuskan_pada` dalam WIB.

## Environment variable

| Nama | Dipakai untuk |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Login dan Realtime di browser |
| `SUPABASE_SERVICE_ROLE_KEY` | Akses database dari server |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Model utama |
| `GROQ_API_KEY`, `GROQ_MODEL` | Model cadangan |
| `WA_ACCESS_TOKEN`, `WA_PHONE_NUMBER_ID` | Mengirim pesan |
| `WA_APP_SECRET`, `WA_VERIFY_TOKEN` | Memeriksa webhook |
| `APP_URL` | Tautan nota |

Selain yang berawalan `NEXT_PUBLIC_`, semuanya hanya boleh dibaca di server.

## Pembagian folder

| Folder | Pemilik |
| --- | --- |
| `app/dashboard`, `app/masuk`, `app/layout.tsx`, `app/globals.css`, `app/page.tsx`, `components/ui` | Tugas 1, dashboard |
| `app/api` selain `coba` dan `whatsapp`, `lib/db`, `lib/tipe.ts`, `supabase`, `package.json`, file konfigurasi, `README.md`, `docs` | Tugas 2, backend |
| `lib/agen` | Tugas 3, agen AI |
| `lib/whatsapp`, `app/api/whatsapp`, `app/api/coba`, `app/coba`, `app/katalog`, `app/nota` | Tugas 4, WhatsApp dan pelanggan |
