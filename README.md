<p align="center">
  <img src="app/icon.svg" width="88" alt="Logo Kuelola">
</p>

<h1 align="center">Kuelola</h1>

<p align="center">
  Ceritakan usaha kue Anda lewat percakapan, lalu AI menyiapkan toko online Anda.<br>
  <a href="https://kuelola.vercel.app">kuelola.vercel.app</a>
</p>

Kuelola membantu penjual kue rumahan membuka toko online lewat percakapan, bukan sekadar chatbot. AI Builder (agen pendamping) menanyakan menu, harga, jadwal, dan aturan toko, lalu mengisi satu data bersama untuk tiga hasil sekaligus: **website katalog pembeli**, **dashboard admin penjual**, dan **agen AI toko**. Penjual memeriksa hasilnya dulu sebelum membuka toko—tanpa membuat kode atau melatih model baru.

Proyek ini dibuat untuk Tech League 2026 GDG on Campus IPB University, cabang Software Development.

| Website katalog pembeli | Dashboard admin penjual | Agen AI toko |
| :---: | :---: | :---: |
| <img src="public/beranda/katalog-kue-bunda.webp" width="240" alt="Kartu Brownies Panggang Rp55.000 di katalog pembeli Kue Bunda"> | <img src="public/beranda/dashboard-kue-bunda.webp" width="240" alt="Ringkasan Pesanan di dashboard admin penjual Kue Bunda"> | <img src="public/beranda/agen-kue-bunda.webp" width="240" alt="Jawaban agen AI Kue Bunda di chat web"> |

## Fitur

- **Satu percakapan, tiga hasil.** Penjual menjawab pertanyaan AI Builder (nama toko, warna tampilan bebas/hex, daftar kue beserta satuan & spesifikasi isi/ukuran, jadwal, ongkir fleksibel per radius/jarak, dan cara bayar), lalu data yang sama muncul di katalog pembeli, menyelaraskan tema dashboard admin, dan dipakai agen AI toko.
- **Website katalog, akun pembeli Google OAuth & Pesanan Saya.** Pembeli bebas melihat menu, harga, dan sisa stok; saat memesan, mengobrol, atau membuka **Pesanan Saya**, pembeli masuk dengan Google OAuth dan memilih username unik untuk memantau status pesanan, membatalkan pesanan sesuai batas waktu dari owner, atau mengajukan refund.
- **Bot Telegram 24 jam (`@Kuelolabot`) & DM Instagram (akun uji).** Setiap toko otomatis mendapat link bot Telegram (`t.me/Kuelolabot?start=<slug>`) untuk ditaruh di bio Instagram/media sosial dengan verifikasi akun 1-klik; DM Instagram langsung didukung khusus untuk akun uji Kue Bunda (`@kue.bunda20`).
- **Kue siap ambil dan pre-order,** lengkap dengan hari buka, hari tutup mingguan, tanggal libur, jam ambil/antar, ongkir, dan batas pesanan per hari.
- **Kalender jadwal:** siapa yang mengambil atau diantar, jam berapa, dan kue apa saja.
- **Pembayaran QRIS atau transfer.** Setelah penjual menerima pesanan, stok ditahan dan tagihan dikirim (batas 3 jam sejak tagihan dikirim). Agen membantu mencocokkan nominal, penerima, dan waktu di foto bukti bayar.
- **Asisten AI di dashboard.** Penjual menulis "naikin harga brownies 5rb" atau "Selasa libur", data toko langsung berubah.
- **Notifikasi pesanan di HP dan laptop.** Aplikasi bisa dipasang dari browser (PWA).
- **Nota otomatis, grafik penjualan, dan daftar kue terlaris.**

## Cara kerja

### 1. Menyiapkan toko lewat AI Builder
1. Penjual mendaftar dan mengobrol dengan **agen pendamping** di `/mulai` soal nama toko, daftar kue, harga, stok, jadwal, pengantaran, dan cara bayar.
2. Agen menyimpan jawaban ke database toko yang sama untuk katalog, dashboard, dan agen toko.
3. Penjual memeriksa data dan menekan tombol buka toko (agen tidak pernah membuka toko sendiri).

### 2. Alur pesanan (v2)
1. **Pembeli** melihat katalog atau memesan lewat chat web (atau DM Instagram pada akun uji `@kue.bunda20`).
2. **Agen toko** mengecek menu, stok, dan jadwal, lalu menyusun rincian pesanan untuk disetujui pembeli.
3. **Penjual** menerima atau menolak pesanan di dashboard (keputusan akhir selalu di tangan penjual).
4. **Jika diterima (bayar di muka):** sistem menahan stok dan mengirim tagihan QRIS/rekening toko dengan batas pembayaran **3 jam sejak tagihan dikirim**. Pembeli mengunggah bukti transfer, agen mencocokkan nominal, penerima, serta waktu transaksi, lalu pesanan diproses hingga selesai dan nota dikirim. (Untuk bayar saat ambil, setelah diterima pesanan langsung diproses tanpa menunggu bukti transfer.)

Kalau penjual menolak, pembeli dikabari beserta alasannya.

Ada dua peran agen. **Agen pendamping** mewawancarai penjual untuk menyiapkan toko, lalu mendampingi di dashboard. **Agen toko** melayani pembeli di chat web (dan DM Instagram akun uji).

| | Agen | Penjual |
| --- | --- | --- |
| Data toko | Mengisi katalog, dashboard, dan profil dari jawaban penjual | Memeriksa, mengubah kapan saja, lalu membuka toko |
| Pesanan | Mengecek stok & jadwal, menyusun draf, mengajukan ke dashboard | Menerima atau menolak pesanan |
| Pembayaran | Mengirim tagihan setelah diterima, mencocokkan foto bukti | Memastikan uang masuk, menyelesaikan pesanan |
| Stok | Mengecek sebelum mengajukan pesanan | Mengisi stok awal; sistem menahan stok saat pesanan diterima |

Agen toko tidak punya tool untuk menerima pesanan atau membuka toko. Asisten di dashboard hanya memproses pesanan kalau penjual sendiri menulis atau menekan "Terima JL-0042", dan syarat itu diperiksa kode. Prompt injection dari chat pembeli tidak bisa melewati penjual.

## Arsitektur

![Arsitektur Kuelola: antarmuka dan API, dua agen AI, pelaksana alat, model AI, dan Supabase](docs/gambar/arsitektur.png)

Skema database, daftar tool, dan endpoint ada di [docs/kontrak.md](docs/kontrak.md).

## Stack

- **App:** Next.js 16, React 19, TypeScript, Tailwind CSS 4
- **Backend:** Supabase (PostgreSQL, Auth, Storage, Realtime)
- **AI:** Gemini API, fallback ke Groq
- **Integrasi:** Telegram Bot API (`@Kuelolabot`), Instagram API (akun uji), Web Push
- **Testing:** Vitest
- **Deploy:** Vercel

## Demo

Buka [Kue Bunda](https://kuelola.vercel.app/toko/kue-bunda), lalu chat "kak mau brownies 2 buat besok". Balasannya datang sekitar 10 detik kemudian, karena agen menunggu kalau-kalau pembeli masih mengetik.

Untuk melihat sisi penjual, masuk dengan akun demo atau [buat toko baru](https://kuelola.vercel.app/daftar).

```
Email     kuebunda@example.com
Password  kuebunda2027
```

Data di toko itu fiktif.

## Menjalankan secara lokal

Yang dibutuhkan: Node.js 24, proyek [Supabase](https://supabase.com), dan API key [Gemini](https://aistudio.google.com/apikey). API key [Groq](https://console.groq.com/keys) dipakai untuk fallback.

```sh
git clone https://github.com/makhdanramadhan-ui/kuelola.git
cd kuelola
npm install
cp .env.example .env.local
```

Isi `.env.local`, lalu jalankan migrasi sesuai [supabase/README.md](supabase/README.md). Setelah itu:

```sh
SANDI_CONTOH=password-akun-demo node --env-file=.env.local supabase/contoh/isi.mjs
npm run dev
```

Perintah pertama mengisi dua toko contoh. Aplikasinya terbuka di http://localhost:3000.

### Environment variables

| Variabel | Keterangan |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | URL proyek Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Anon key Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key, jangan sampai bocor ke client |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Model utama |
| `GROQ_API_KEY`, `GROQ_MODEL` | Model fallback |
| `APP_URL` | URL aplikasi. Harus HTTPS supaya notifikasi terkirim |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Web Push. Buat dengan `npx web-push generate-vapid-keys` |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `NEXT_PUBLIC_TELEGRAM_BOT_USERNAME` | Bot Telegram 24 jam (`@Kuelolabot`) |
| `IG_ACCESS_TOKEN` | DM Instagram untuk akun uji (`@kue.bunda20`), opsional |

### Login Google (opsional)

1. Di [Google Cloud Console](https://console.cloud.google.com/auth/clients), buat OAuth client jenis **Web application** dengan redirect URI `https://REF_PROYEK.supabase.co/auth/v1/callback`.
2. Di Supabase, buka **Authentication > Sign In / Providers > Google**, nyalakan, lalu tempel client ID dan client secret.
3. Di **Authentication > URL Configuration**, isi Site URL dengan alamat aplikasi dan tambahkan `ALAMAT_APLIKASI/api/masuk/google**` ke Redirect URLs.

Tombol Google muncul sendiri di halaman masuk dan daftar paling lama satu menit setelah dinyalakan.

### DM Instagram (opsional, khusus akun uji)

Integrasi DM Instagram saat ini hanya dipakai pada akun uji Kue Bunda (`@kue.bunda20`) dan tidak otomatis tersedia untuk semua toko. Isi `IG_ACCESS_TOKEN` dengan token yang punya izin `instagram_basic` dan `instagram_manage_messages`, lalu isi `ig_account_id` di baris toko dengan ID akun profesionalnya. DM diperiksa setiap 6 detik selama dashboard penjual terbuka.

### Testing

```sh
npm run lint
npm run typecheck
npm test
npm run test:model   # memakai kuota API
```

## Tim

- Muhamad Akhdan Ramadhan: ketua, agen AI, integrasi
- Bagas Aditya Putra Rinaldi: database
- Binggie Rashel Prasetyo: review UI, materi visual
- Fauzan Nafis Jiyad Akbar: ide awal, alur pembeli, video demo

## Lisensi

© 2026 tim Kuelola. Atribusi foto kue ada di [supabase/contoh/ATRIBUSI.md](supabase/contoh/ATRIBUSI.md). Font Young Serif dan Figtree berlisensi SIL OFL 1.1, ikon Lucide berlisensi ISC.
