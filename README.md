# JagaLapak

Penjual kue cukup mengobrol dengan AI, lalu tokonya punya katalog dan agen yang melayani pesanan. Penjual tetap yang memutuskan pesanan diterima atau tidak.

Dibuat untuk Tech League 2026 GDG on Campus IPB University, cabang Software Development. Aplikasi sedang dikembangkan.

## Masalahnya

Penjual kue rumahan menerima pesanan lewat chat sambil tetap memanggang. Setiap pesanan punya tanggal ambil, rasa, dan tulisan yang berbeda. Pertanyaan yang sama harus dijawab berkali-kali, detail pesanan tercecer di chat, dan nota ditulis satu per satu.

## Cara kerjanya

**Menyiapkan toko**

1. Penjual mendaftar, lalu agen pendamping bertanya satu per satu: nama toko, kue yang dijual, harga, dan jadwal.
2. Penjual menjawab dengan bahasa sehari-hari. "Brownies 50rb" sudah cukup.
3. Penjual mencoba tokonya sebagai pembeli, memeriksa isinya, lalu menekan **Buka toko**.

**Menerima pesanan**

1. Pelanggan mengirim chat, misalnya "mau kue ulang tahun cokelat buat Sabtu".
2. Agen toko mencari produk, memeriksa stok atau tanggal, menanyakan detail yang kurang, lalu menyusun draf.
3. Setelah pelanggan setuju, pesanan masuk ke dashboard penjual.
4. Penjual menekan **Terima** atau **Tolak**.
5. Kalau diterima, nota terkirim ke pelanggan.

## Fitur

| Fitur | Pengguna | Isi |
| --- | --- | --- |
| Agen pendamping | Penjual | Menuntun penjual menyiapkan toko langkah demi langkah, bisa berhenti dan dilanjutkan kapan saja |
| Agen toko | Pelanggan | Menjawab dari data toko, lalu menyusun pesanan sampai siap diputuskan penjual |
| Persetujuan pesanan | Penjual | Detail pesanan, isi percakapan, dan langkah yang sudah dijalankan agen |
| Pre-order | Keduanya | Tanggal ambil mengikuti jadwal, hari tutup, dan kapasitas harian penjual |
| Katalog | Keduanya | Setiap toko punya halaman sendiri dengan foto dan harganya |
| Nota dan grafik | Keduanya | Nota untuk pelanggan, penjualan dan kue terlaris untuk penjual |

## Batas wewenang agen

| Tindakan | Agen | Penjual |
| --- | :---: | :---: |
| Mengisi data toko selama persiapan | Ya | Ya |
| Membuka toko | Tidak | Ya |
| Menyusun dan mengajukan pesanan | Ya | Tidak |
| Menerima atau menolak pesanan | Tidak | Ya |
| Mengubah stok dan harga setelah toko buka | Tidak | Ya |

Agen tidak punya alat untuk membuka toko atau menerima pesanan. Jadi, chat yang mencoba membujuk agen tetap tidak bisa melewati keputusan penjual.

## Arsitektur

```mermaid
flowchart LR
    J[Penjual] --> M[Agen pendamping]
    M --> D[(PostgreSQL)]
    P[Pelanggan] -->|WhatsApp atau chat web| A[Agen toko]
    A <--> D
    D --> O[Dashboard penjual]
    J --> O
    O -->|Terima| N[Potong stok dan kirim nota]
    N --> P
```

| Bagian | Teknologi |
| --- | --- |
| Web dan API | Next.js, TypeScript, Tailwind CSS |
| Database, login, foto, notifikasi | Supabase |
| Agen | Gemini API dengan function calling, Groq sebagai cadangan |
| Pesan | WhatsApp Cloud API dan chat web |
| Grafik | Recharts |
| Hosting | Vercel |

Struktur data, daftar alat agen, dan endpoint ada di [docs/kontrak.md](docs/kontrak.md).
