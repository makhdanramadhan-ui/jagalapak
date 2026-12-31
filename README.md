<p align="center">
  <img src="app/icon.svg" width="88" alt="Logo Kuelola">
</p>

<h1 align="center">Kuelola</h1>

<p align="center">
  Asisten AI yang melayani pembeli toko kue rumahan.<br>
  <a href="https://kuelola.vercel.app">kuelola.vercel.app</a>
</p>

Penjual kue rumahan biasanya menerima pesanan lewat chat sambil memanggang. Kuelola mengambil alih bagian chat-nya: menjawab pertanyaan, mengecek stok dan tanggal, mencatat pesanan, lalu mencocokkan bukti bayar. Penjual tinggal menerima atau menolak.

Proyek ini dibuat untuk Tech League 2026 GDG on Campus IPB University, cabang Software Development.

| Menyiapkan toko | Memesan kue | Memutuskan pesanan |
| :---: | :---: | :---: |
| <img src="docs/gambar/wawancara.png" width="240" alt="Penjual menyiapkan toko lewat chat"> | <img src="docs/gambar/pesan.png" width="240" alt="Pembeli memesan kue lewat chat"> | <img src="docs/gambar/detail.png" width="240" alt="Penjual melihat detail pesanan"> |

## Fitur

- Setup toko lewat chat. Penjual cukup menulis "brownies 50rb" dan kuenya masuk katalog.
- Pesanan lewat DM Instagram atau chat web, dilayani agen yang sama.
- Pesan langsung dari katalog untuk pembeli yang tidak mau mengobrol.
- Kue siap ambil dan pre-order, lengkap dengan hari tutup dan batas pesanan per hari.
- Kalender jadwal: jam, diambil atau diantar, alamat, dan isi pesanannya.
- Pengantaran gratis atau dengan ongkir. Ongkirnya langsung masuk ke total.
- Pembayaran QRIS, transfer bank, dan e-wallet. Pembeli menerima semua pilihannya sekaligus. Agen mengecek nominal, penerima, dan tanggal di foto bukti.
- Asisten AI di dashboard. Penjual menulis "naikin harga brownies 5rb" atau "Selasa libur", tokonya langsung berubah.
- Notifikasi pesanan di HP dan laptop. Aplikasinya bisa dipasang dari browser.
- Nota otomatis, grafik penjualan, dan daftar kue terlaris.

## Cara kerja

![Alur pesanan: pembeli memesan lewat DM Instagram atau chat web, agen menyusun pesanan dan mencocokkan bukti bayar, penjual memutuskan, stok berkurang dan nota terkirim](docs/gambar/alur.png)

Kalau penjual menolak, pembeli dikabari beserta alasannya. Toko yang dibayar saat kue diambil tidak melewati langkah 5.

Ada dua agen. **Agen pendamping** mewawancarai penjual sampai tokonya siap, lalu menjadi asisten di dashboard. **Agen toko** melayani pembeli.

| | Agen | Penjual |
| --- | --- | --- |
| Data toko | Mengisi dari jawaban penjual | Memeriksa, lalu membuka toko |
| Pesanan | Mencatat dan mengajukan | Menerima atau menolak |
| Pembayaran | Mengirim tagihan, mengecek bukti | Memastikan uangnya masuk |
| Stok | Mengecek sebelum pesanan diajukan | Mengisi stok awal |

Kue ditahan selama pembeli membayar, jadi dua orang tidak bisa membayar kue terakhir yang sama. Pesanan tanpa bukti bayar batal otomatis setelah 3 jam. Stok berkurang begitu pesanan diterima. Agen toko tidak punya tool untuk menerima pesanan. Asisten di dashboard hanya memproses pesanan kalau penjual sendiri menulis atau menekan "Terima JL-0042", dan syarat itu diperiksa kode. Prompt injection dari chat pembeli tidak bisa melewati penjual.

## Arsitektur

![Arsitektur Kuelola: antarmuka dan API, dua agen AI, pelaksana alat, model AI, dan Supabase](docs/gambar/arsitektur.png)

Skema database, daftar tool, dan endpoint ada di [docs/kontrak.md](docs/kontrak.md).

## Stack

- **App:** Next.js 16, React 19, TypeScript, Tailwind CSS 4
- **Backend:** Supabase (PostgreSQL, Auth, Storage, Realtime)
- **AI:** Gemini API, fallback ke Groq
- **Integrasi:** Instagram API, Web Push
- **Testing:** Vitest
- **Deploy:** Vercel

## Demo

Buka [Kue Bunda](https://kuelola.vercel.app/toko/kue-bunda) atau [Dapur Rani](https://kuelola.vercel.app/toko/dapur-rani), lalu chat "kak mau brownies 2 buat besok". Balasannya datang sekitar 10 detik kemudian, karena agen menunggu kalau-kalau pembeli masih mengetik.

Untuk melihat sisi penjual, masuk dengan akun demo atau [buat toko baru](https://kuelola.vercel.app/daftar).

```
Email     kuebunda@example.com
Password  kuebunda2027
```

Data di kedua toko itu fiktif.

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
| `IG_ACCESS_TOKEN` | DM Instagram, opsional |
| `WA_ACCESS_TOKEN`, `WA_APP_SECRET`, `WA_VERIFY_TOKEN` | WhatsApp Cloud API, opsional |

### Login Google (opsional)

1. Di [Google Cloud Console](https://console.cloud.google.com/auth/clients), buat OAuth client jenis **Web application** dengan redirect URI `https://REF_PROYEK.supabase.co/auth/v1/callback`.
2. Di Supabase, buka **Authentication > Sign In / Providers > Google**, nyalakan, lalu tempel client ID dan client secret.
3. Di **Authentication > URL Configuration**, isi Site URL dengan alamat aplikasi dan tambahkan `ALAMAT_APLIKASI/api/masuk/google**` ke Redirect URLs.

Tombol Google muncul sendiri di halaman masuk dan daftar paling lama satu menit setelah dinyalakan.

### DM Instagram (opsional)

Isi `IG_ACCESS_TOKEN` dengan token yang punya izin `instagram_basic` dan `instagram_manage_messages`, lalu isi `ig_account_id` di baris toko dengan ID akun profesionalnya. DM diperiksa setiap 10 detik oleh pemicu di `supabase/pemicu.sql`, tanpa perlu membuka dashboard.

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
