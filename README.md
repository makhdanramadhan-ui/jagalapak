# Kuelola

Penjual kue cukup mengobrol dengan AI, lalu tokonya punya katalog dan agen yang melayani pesanan. Penjual tetap yang memutuskan pesanan diterima atau tidak.

Dibuat untuk Tech League 2026 GDG on Campus IPB University, cabang Software Development. Aplikasinya bisa dicoba di https://kuelola.vercel.app.

## Masalahnya

Penjual kue rumahan menerima pesanan lewat chat sambil tetap memanggang. Setiap pesanan punya tanggal ambil, rasa, dan tulisan yang berbeda. Pertanyaan yang sama harus dijawab berkali-kali, detail pesanan tercecer di chat, dan nota ditulis satu per satu.

## Cara kerjanya

**Menyiapkan toko**

1. Penjual mendaftar, lalu agen pendamping bertanya satu per satu: nama toko, kue yang dijual, harga, jadwal, dan cara bayar.
2. Penjual menjawab dengan bahasa sehari-hari. "Brownies 50rb" sudah cukup.
3. Penjual mencoba tokonya sebagai pembeli, memeriksa isinya, lalu menekan **Buka toko**.

**Menerima pesanan**

1. Pelanggan mengirim chat, misalnya "mau kue ulang tahun cokelat buat Sabtu".
2. Agen toko mencari produk, memeriksa stok atau tanggal, menanyakan detail yang kurang, lalu menyusun draf.
3. Setelah pelanggan setuju, agen mengirim QRIS atau rekening toko beserta totalnya.
4. Pelanggan mengirim foto bukti bayar. Agen menolak bukti yang nominal, penerima, atau tanggalnya tidak sesuai, juga bukti yang sudah pernah dipakai.
5. Penjual mendapat notifikasi di HP atau laptop, memeriksa uangnya di rekening sendiri, lalu menekan **Uang masuk, terima** atau **Tolak**.
6. Kalau diterima, nota terkirim ke pelanggan.

Toko yang dibayar saat kue diambil melewati langkah 3 dan 4.

## Fitur

| Fitur | Pengguna | Isi |
| --- | --- | --- |
| Agen pendamping | Penjual | Menuntun penjual menyiapkan toko langkah demi langkah, bisa berhenti dan dilanjutkan kapan saja |
| Agen toko | Pelanggan | Menjawab dari data toko, lalu menyusun pesanan sampai siap diputuskan penjual |
| Pembayaran | Keduanya | QRIS atau rekening dikirim otomatis, foto bukti dicocokkan dengan pesanannya |
| Notifikasi | Penjual | Kabar pesanan dan bukti bayar di HP atau laptop, aplikasinya bisa dipasang dari browser |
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
| Mencocokkan bukti bayar dengan pesanan | Ya | Ya |
| Menyatakan uang sudah masuk | Tidak | Ya |
| Menerima atau menolak pesanan | Tidak | Ya |
| Mengubah stok dan harga setelah toko buka | Tidak | Ya |

Agen tidak punya alat untuk membuka toko atau menerima pesanan. Jadi, chat yang mencoba membujuk agen tetap tidak bisa melewati keputusan penjual. Foto bukti bisa dipalsukan, karena itu kecocokan bukti hanya menjadi bahan periksa untuk penjual.

## Arsitektur

```mermaid
flowchart LR
    J[Penjual] --> M[Agen pendamping]
    M --> D[(PostgreSQL)]
    P[Pelanggan] -->|Chat web atau DM Instagram| A[Agen toko]
    A <--> D
    D --> O[Dashboard penjual]
    J --> O
    O -->|Terima| N[Potong stok dan kirim nota]
    N --> P
```

| Bagian | Teknologi |
| --- | --- |
| Web dan API | Next.js, TypeScript, Tailwind CSS |
| Database, login, foto, pembaruan langsung | Supabase |
| Agen | Gemini API dengan function calling dan pembacaan gambar, Groq sebagai cadangan |
| Pesan | Chat web dan Instagram API. Sambungan WhatsApp Cloud API tersedia di kode, belum dibuka |
| Notifikasi perangkat | Web Push dan PWA |
| Hosting | Vercel |

Struktur data, daftar alat agen, dan endpoint ada di [docs/kontrak.md](docs/kontrak.md).

## Mencoba aplikasi

**Sebagai pembeli.** Buka [Kue Bunda](https://kuelola.vercel.app/toko/kue-bunda) atau [Dapur Rani](https://kuelola.vercel.app/toko/dapur-rani), tekan **Tanya atau pesan lewat chat**, lalu tulis misalnya "kak mau brownies 2 buat besok". Asisten membalas sekitar 10 detik setelah pesan terakhir supaya beberapa chat beruntun dijawab sekaligus.

**Sebagai penjual.** Buat toko baru di [halaman daftar](https://kuelola.vercel.app/daftar), atau masuk ke toko contoh:

| Email | Kata sandi |
| --- | --- |
| `kuebunda@example.com` | `kuebunda2027` |

Pesanan dari chat muncul di menu **Pesanan** tanpa memuat ulang halaman. Data di toko contoh fiktif.

## Menjalankan di komputer sendiri

Kebutuhan: Node.js 24, proyek [Supabase](https://supabase.com), dan API key [Gemini](https://aistudio.google.com/apikey). Key [Groq](https://console.groq.com/keys) dipakai sebagai cadangan.

1. Pasang paket dan siapkan pengaturan.

   ```sh
   npm install
   cp .env.example .env.local
   ```

2. Isi `.env.local`.

   | Nama | Isi |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | URL dan kunci publik proyek Supabase |
   | `SUPABASE_SERVICE_ROLE_KEY` | Kunci server Supabase, rahasia |
   | `GEMINI_API_KEY`, `GEMINI_MODEL` | Model utama |
   | `GROQ_API_KEY`, `GROQ_MODEL` | Model cadangan |
   | `WA_ACCESS_TOKEN`, `WA_APP_SECRET`, `WA_VERIFY_TOKEN` | WhatsApp Cloud API, boleh kosong |
   | `IG_ACCESS_TOKEN` | DM Instagram, boleh kosong |
   | `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Notifikasi perangkat, buat dengan `npx web-push generate-vapid-keys` |
   | `APP_URL` | Alamat aplikasi, dipakai di tautan nota. Notifikasi baru terkirim kalau alamatnya HTTPS |

3. Terapkan migrasi database dengan mengikuti [supabase/README.md](supabase/README.md).
4. Isi dua toko contoh. `SANDI_CONTOH` menjadi kata sandi akun Kue Bunda.

   ```sh
   SANDI_CONTOH=kata-sandi node --env-file=.env.local supabase/contoh/isi.mjs
   ```

   Untuk mengisi grafik penjualan 30 hari, jalankan [riwayat.sql](supabase/contoh/riwayat.sql) di SQL Editor.

5. Jalankan `npm run dev`, lalu buka http://localhost:3000.

### Menyalakan login Google

1. Di [Google Cloud Console](https://console.cloud.google.com/auth/clients), buat OAuth client jenis **Web application** dengan redirect URI `https://REF_PROYEK.supabase.co/auth/v1/callback`.
2. Di Supabase, buka **Authentication > Sign In / Providers > Google**, nyalakan, lalu tempel client ID dan client secret.
3. Di **Authentication > URL Configuration**, isi Site URL dengan alamat aplikasi dan tambahkan `ALAMAT_APLIKASI/api/masuk/google**` ke Redirect URLs.

Tombol Google muncul sendiri di halaman masuk dan daftar paling lama satu menit setelah dinyalakan.

### Menyambungkan Instagram

Isi `IG_ACCESS_TOKEN` dengan token yang punya izin `instagram_basic` dan `instagram_manage_messages`, lalu isi `ig_account_id` di baris toko dengan ID akun profesionalnya. DM diperiksa setiap 6 detik selama dashboard penjual terbuka.

### Menyambungkan WhatsApp

Arahkan webhook aplikasi Meta ke `/api/whatsapp/webhook`, langganan field `messages`, lalu isi `wa_phone_number_id` di baris toko yang dipakai. Toko lain tetap menerima pesanan lewat chat web.

### Pemeriksaan

| Perintah | Isi |
| --- | --- |
| `npm run lint`, `npm run typecheck` | Gaya dan tipe kode |
| `npm test` | Tes otomatis tanpa jaringan |
| `npm run test:model` | Percakapan dengan model asli, memakai kuota API |

## Lisensi dan atribusi

Hak cipta 2026 tim Kuelola. Sumber dan lisensi foto kue ada di [supabase/contoh/ATRIBUSI.md](supabase/contoh/ATRIBUSI.md). Huruf Young Serif dan Figtree memakai SIL Open Font License 1.1, ikon dari Lucide memakai ISC License.
