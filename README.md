# JagaLapak

Agen AI yang melayani pesanan WhatsApp untuk UMKM. Pemilik toko tetap yang memutuskan pesanan diterima atau tidak.

Dibuat untuk Tech League 2026 GDG on Campus IPB University, cabang Software Development. Aplikasi sedang dikembangkan.

## Masalahnya

Toko roti rumahan biasanya menerima pesanan lewat WhatsApp sambil tetap memanggang. Pertanyaan yang sama masuk berkali-kali: stok masih ada, harganya berapa, bisa pesan untuk Sabtu atau tidak. Pesanan tercecer di chat, stok dihitung dari ingatan, dan nota ditulis satu per satu.

## Cara kerjanya

1. Pelanggan mengirim chat ke WhatsApp toko, misalnya "mau 20 roti cokelat buat Sabtu".
2. Agen mencari produk, memeriksa stok atau jadwal booking, lalu menyusun draf pesanan.
3. Setelah pelanggan setuju dengan drafnya, pesanan masuk ke dashboard pemilik.
4. Pemilik menekan **Terima** atau **Tolak**.
5. Kalau diterima, stok berkurang dan nota terkirim ke WhatsApp pelanggan.

Pelanggan tidak perlu memasang aplikasi. Katalog produk bisa dibuka di web, sedangkan pemesanan tetap lewat WhatsApp.

## Fitur

| Fitur | Pengguna | Isi |
| --- | --- | --- |
| Agen pesanan | Pelanggan | Menjawab soal produk dan stok, lalu menyusun pesanan sampai siap diputuskan pemilik |
| Persetujuan pesanan | Pemilik | Detail pesanan, isi percakapan, dan langkah yang sudah dijalankan agen |
| Booking | Keduanya | Pesanan untuk tanggal tertentu, tidak memotong stok hari ini |
| Nota | Pelanggan | Dikirim ke WhatsApp setelah pesanan diterima |
| Produk dan katalog | Keduanya | Pemilik mengatur produk, perubahannya langsung tampil di katalog |
| Grafik penjualan | Pemilik | Penjualan dari waktu ke waktu dan produk terlaris |

## Batas wewenang agen

| Tindakan | Agen | Pemilik |
| --- | :---: | :---: |
| Membaca produk, stok, dan jadwal booking | Ya | Ya |
| Menyusun dan mengajukan pesanan | Ya | Ya |
| Menerima atau menolak pesanan | Tidak | Ya |
| Mengubah stok dan harga | Tidak | Ya |
| Memicu pengiriman nota | Tidak | Ya |

Agen tidak punya alat untuk menerima pesanan. Jadi, chat yang mencoba membujuk agen tetap tidak bisa melewati keputusan pemilik.

## Arsitektur

```mermaid
flowchart LR
    P[Pelanggan di WhatsApp] --> W[Webhook]
    S[Simulator chat di web] --> A
    W --> A[Agen AI]
    A <--> T[Alat agen]
    T <--> D[(PostgreSQL)]
    D --> O[Dashboard pemilik]
    O -->|Terima| N[Potong stok dan kirim nota]
    N --> D
    N --> P
```

| Bagian | Teknologi |
| --- | --- |
| Web dan API | Next.js, TypeScript, Tailwind CSS |
| Database, login, notifikasi | Supabase |
| Agen | Gemini API dengan function calling, Groq sebagai cadangan |
| Pesan | WhatsApp Cloud API |
| Grafik | Recharts |
| Hosting | Vercel |

Struktur data, daftar alat agen, dan endpoint ada di [docs/kontrak.md](docs/kontrak.md).
