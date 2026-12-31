<p align="center">
  <img src="app/icon.svg" width="96" alt="Logo Kuelola">
</p>

<h1 align="center">Kuelola</h1>

<p align="center">
  Anda membuat kuenya, AI melayani pembelinya.<br>
  <a href="https://kuelola.vercel.app"><b>Coba aplikasinya</b></a>
</p>

Kuelola memberi setiap penjual kue rumahan asisten AI sendiri. Penjual cukup mengobrol untuk menyiapkan toko. Setelah itu asisten menjawab chat, memeriksa stok dan tanggal, menyusun pesanan, dan mencocokkan bukti bayar. Keputusan akhir tetap di tangan penjual.

Dibuat untuk Tech League 2026 GDG on Campus IPB University, cabang Software Development.

| Toko jadi dari obrolan | AI menyusun pesanan | Penjual memutuskan |
| :---: | :---: | :---: |
| <img src="docs/gambar/wawancara.png" width="240" alt="Agen pendamping mewawancarai penjual"> | <img src="docs/gambar/pesan.png" width="240" alt="Agen toko menyusun pesanan dari chat"> | <img src="docs/gambar/detail.png" width="240" alt="Penjual menerima atau menolak pesanan"> |

## Masalah yang diselesaikan

Penjual kue rumahan menerima pesanan lewat chat sambil tetap memanggang. Setiap pesanan punya tanggal ambil, rasa, dan tulisan yang berbeda. Pertanyaan yang sama harus dijawab berkali-kali, detail pesanan tercecer di chat, dan nota ditulis satu per satu.

## Fitur utama

- **Toko jadi dari obrolan.** Agen pendamping menanyakan nama toko, kue, harga, jadwal, dan cara bayar satu per satu. "Brownies 50rb" sudah cukup.
- **Asisten yang bertindak.** Agen toko membaca chat bebas, memeriksa stok dan tanggal ambil, menanyakan detail yang kurang, lalu menyusun pesanan beserta totalnya.
- **Pembayaran yang diperiksa dua kali.** Agen mengirim QRIS atau rekening dan mencocokkan foto buktinya. Penjual memastikan uangnya masuk.
- **Persetujuan satu ketukan.** Penjual melihat pesanan, percakapan, dan langkah yang sudah dikerjakan AI. Setelah diterima, stok berkurang dan nota terkirim otomatis.
- **Jadwal yang melindungi dapur.** Jarak waktu pesan, hari libur, dan batas pesanan per hari diperiksa sebelum pesanan diajukan.
- **Notifikasi di HP dan laptop.** Pesanan dan bukti bayar langsung dikabarkan. Aplikasinya bisa dipasang dari browser.
- **Katalog dan hasil jualan.** Setiap toko punya halaman sendiri, grafik penjualan, dan daftar kue terlaris.

## Cara kerja

```mermaid
flowchart LR
    A[Pembeli menulis pesan] --> B[Agen memeriksa stok dan tanggal]
    B --> C[Pembeli menyetujui rincian]
    C --> D[Agen mengirim QRIS dan mencocokkan bukti]
    D --> E{Penjual memeriksa uang masuk}
    E -->|Terima| F[Stok berkurang, nota terkirim]
    E -->|Tolak| G[Pembeli dikabari beserta alasannya]
```

Toko yang dibayar saat kue diambil melewati langkah pembayaran.

### Pembagian peran AI dan penjual

| Tindakan | AI | Penjual |
| --- | --- | --- |
| Menyiapkan toko | Bertanya dan mengisi data | Memeriksa, lalu membuka toko |
| Melayani pembeli | Menjawab dan menyusun pesanan | Bisa mengambil alih kapan saja |
| Pembayaran | Mengirim tagihan dan mencocokkan bukti | Memastikan uang sudah masuk |
| Keputusan pesanan | Menyiapkan semua yang perlu diperiksa | Menerima atau menolak |
| Stok | Diperiksa sebelum pesanan diajukan, berkurang otomatis setelah diterima | Mengisi stok awal dan menambahnya |

Alat untuk membuka toko dan menerima pesanan tidak diberikan kepada AI. Chat yang membujuk AI tetap tidak bisa melewati keputusan penjual.

## Arsitektur

```mermaid
flowchart LR
    J[Penjual] --> W[Antarmuka dan API]
    P[Pembeli] -->|Chat web atau DM Instagram| W
    W --> AP[Agen pendamping]
    W --> AT[Agen toko]
    AP & AT <--> M[Gemini, cadangan Groq]
    AP & AT --> X[Pelaksana alat]
    X <--> D[(Supabase PostgreSQL)]
    D -->|Pembaruan langsung| W
```

Setiap alat memvalidasi masukannya, dan setiap pemanggilan disimpan sebagai jejak yang bisa dibaca penjual. Struktur data, daftar alat, dan endpoint ada di [docs/kontrak.md](docs/kontrak.md).

## Teknologi

| Bagian | Teknologi |
| --- | --- |
| Web dan API | Next.js 16, React 19, TypeScript, Tailwind CSS 4 |
| Database, login, foto, pembaruan langsung | Supabase |
| Agen AI | Gemini API dengan function calling dan pembacaan gambar, Groq sebagai cadangan |
| Pesan dan notifikasi | Chat web, Instagram API, Web Push |
| Validasi dan pengujian | Zod, Vitest, ESLint |
| Hosting | Vercel |

## Contoh penggunaan

**Sebagai pembeli.** Buka [Kue Bunda](https://kuelola.vercel.app/toko/kue-bunda) atau [Dapur Rani](https://kuelola.vercel.app/toko/dapur-rani), tekan **Tanya atau pesan lewat chat**, lalu tulis "kak mau brownies 2 buat besok". Asisten menunggu sekitar 10 detik supaya beberapa chat beruntun dijawab sekaligus.

**Sebagai penjual.** Buat toko di [halaman daftar](https://kuelola.vercel.app/daftar) dan jawab pertanyaan asisten, atau masuk dengan akun demo. Pesanan dari chat muncul di menu **Pesanan** tanpa memuat ulang halaman.

## Akun demo

| Email | Kata sandi |
| --- | --- |
| `kuebunda@example.com` | `kuebunda2027` |

Semua data di toko contoh fiktif.

## Menjalankan di komputer sendiri

### Kebutuhan sistem

- Node.js 24
- Proyek [Supabase](https://supabase.com)
- API key [Gemini](https://aistudio.google.com/apikey), dan [Groq](https://console.groq.com/keys) sebagai cadangan

### Variabel lingkungan

| Nama | Isi |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | URL dan kunci publik proyek Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Kunci server Supabase, rahasia |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Model utama |
| `GROQ_API_KEY`, `GROQ_MODEL` | Model cadangan |
| `APP_URL` | Alamat aplikasi untuk tautan nota. Notifikasi membutuhkan alamat HTTPS |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Notifikasi perangkat, buat dengan `npx web-push generate-vapid-keys` |
| `IG_ACCESS_TOKEN` | DM Instagram, boleh kosong |
| `WA_ACCESS_TOKEN`, `WA_APP_SECRET`, `WA_VERIFY_TOKEN` | Sambungan WhatsApp Cloud API, boleh kosong |

### Langkah memulai

1. Pasang paket, lalu isi `.env.local`.

   ```sh
   git clone https://github.com/makhdanramadhan-ui/kuelola.git
   cd kuelola
   npm install
   cp .env.example .env.local
   ```

2. Terapkan migrasi database dengan mengikuti [supabase/README.md](supabase/README.md).
3. Isi dua toko contoh. `SANDI_CONTOH` menjadi kata sandi akun Kue Bunda.

   ```sh
   SANDI_CONTOH=kata-sandi node --env-file=.env.local supabase/contoh/isi.mjs
   ```

4. Jalankan `npm run dev`, lalu buka http://localhost:3000.

### Menyalakan login Google

1. Di [Google Cloud Console](https://console.cloud.google.com/auth/clients), buat OAuth client jenis **Web application** dengan redirect URI `https://REF_PROYEK.supabase.co/auth/v1/callback`.
2. Di Supabase, buka **Authentication > Sign In / Providers > Google**, nyalakan, lalu tempel client ID dan client secret.
3. Di **Authentication > URL Configuration**, isi Site URL dengan alamat aplikasi dan tambahkan `ALAMAT_APLIKASI/api/masuk/google**` ke Redirect URLs.

Tombol Google muncul sendiri di halaman masuk dan daftar paling lama satu menit setelah dinyalakan.

### Menyambungkan Instagram

Isi `IG_ACCESS_TOKEN` dengan token yang punya izin `instagram_basic` dan `instagram_manage_messages`, lalu isi `ig_account_id` di baris toko dengan ID akun profesionalnya. DM diperiksa setiap 6 detik selama dashboard penjual terbuka.

### Pemeriksaan

| Perintah | Isi |
| --- | --- |
| `npm run lint`, `npm run typecheck` | Gaya dan tipe kode |
| `npm test` | Tes otomatis tanpa jaringan |
| `npm run test:model` | Percakapan dengan model asli, memakai kuota API |

## Tim

| Nama | Tanggung jawab |
| --- | --- |
| Muhamad Akhdan Ramadhan | Ketua, agen AI, integrasi, dan rilis |
| Bagas Aditya Putra Rinaldi | Basis data, migrasi, dan keamanan data |
| Binggie Rashel Prasetyo | Peninjauan antarmuka penjual dan materi visual |
| Fauzan Nafis Jiyad Akbar | Gagasan awal, alur pembeli, dan video demonstrasi |

## Lisensi dan penghargaan

Hak cipta 2026 tim Kuelola. Sumber dan lisensi foto kue ada di [supabase/contoh/ATRIBUSI.md](supabase/contoh/ATRIBUSI.md). Huruf Young Serif dan Figtree memakai SIL Open Font License 1.1, ikon dari Lucide memakai ISC License.
