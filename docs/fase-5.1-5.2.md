# Fase 5.1-5.2: routing Telegram dan pesanan langsung

Status: perubahan ada di working tree branch `backend/fase-5-1-2`, belum di-commit dan belum diuji runtime. Semua pemeriksaan di bawah hanya statis (`git diff`, `git diff --check`, inspeksi kode).

## Fase 5.1 - routing toko Telegram

### Penyebab

`lib/telegram/terima.ts` membaca `pelanggan.terakhir_pesan`, tetapi kolom itu tidak ada di skema. Akibatnya setiap pesan Telegram yang lewat jalur pemilihan toko gagal saat pelanggan diperbarui.

### Perubahan

- Migrasi `supabase/migrations/20270117000000_telegram_pilihan_toko.sql`:
  - menambah `pelanggan.terakhir_pesan timestamptz` bila belum ada;
  - mengisi ulang dari `max(coalesce(waktu_kanal, diterima_pada, dibuat_pada))` per pelanggan hanya bila kosong atau lebih lama;
  - membuat partial index `pelanggan_telegram_pilihan_idx` pada `(kanal, id_kanal, terakhir_pesan desc) where kanal = 'telegram'`.
- `lib/tipe.ts`: tipe `Pelanggan` mendapat `terakhir_pesan`.
- `lib/telegram/webhook.ts`: waktu `message.date` diteruskan pada event `/start` bila tersedia; tidak wajib agar tes lama tetap kompatibel.
- `lib/telegram/terima.ts`: `/start` menyimpan waktu event (fallback waktu sekarang), update pelanggan memakai `toko_id` dan memeriksa hasil update. Pemilihan toko membaca maksimal dua kandidat `terakhir_pesan`, mendeteksi timestamp teratas kembar sebagai ambigu, menolak fallback ke toko nonaktif, dan membalas pesan terpisah untuk belum memilih toko, riwayat ambigu, atau toko nonaktif.
- `supabase/audit-telegram-fase-5-1.sql`: audit read-only metadata kolom/index dan agregat chat multi-toko, ambigu, tanpa riwayat jelas, serta chat terbaru pada toko nonaktif.

### Penerapan manual

Jalankan berurutan setelah migrasi `20270115000000_satuan_produk.sql` yang sudah ada di produksi. Jangan replay migrasi lama.

1. `supabase/audit-telegram-fase-5-1.sql` sebelum dan sesudah migrasi untuk membandingkan kondisi.
2. `supabase/migrations/20270117000000_telegram_pilihan_toko.sql`.
3. `supabase/migrations/20270118000000_pesanan_langsung_atomic.sql` (Fase 5.2).

## Fase 5.2 - pesanan langsung

### Perubahan

- Form pelanggan `app/toko/[slug]/pesan/formulir-pesanan.tsx` mengirim `total_dikonfirmasi` dan memakai `Idempotency-Key` stabil untuk isi yang sama sampai berhasil; perubahan isi membuat kunci baru.
- `lib/klien/api.ts`: `kirim()` menerima kunci idempotensi opsional.
- Route `app/api/toko/[slug]/pesan/route.ts`: skema mewajibkan `total_dikonfirmasi`, membaca `Idempotency-Key`, memakai RPC atomik, menyimpan pesan masuk dengan id kanal turunan kunci agar retry tidak menggandakan pesan, lalu hanya mengirim balasan jika pesan baru tersimpan. Respons sukses: `{ diajukan: true, kode, versi, status: "menunggu" }`.
- `lib/agen/pesan-langsung.ts` dan `lib/agen/alat-toko.ts`: validasi draf diekstrak ke `siapkanDraf` dan dipakai bersama oleh alat agen serta pengajuan langsung. Detail ganda ditolak di skema route dan validasi agen. Pengajuan langsung tidak lagi menyimpan draf lewat panggilan RPC terpisah dari sisi aplikasi.
- `lib/agen/penyimpanan.ts`, `penyimpanan-supabase.ts`, dan penyimpanan memori: method `ajukanPesananLangsung` memanggil RPC atomik dan menerima kunci klien.
- Migrasi `supabase/migrations/20270118000000_pesanan_langsung_atomic.sql`:
  - `public.simpan_draf_v3`: membandingkan total yang dikonfirmasi dengan total hasil hitung database; selisih melempar `harga_berubah`;
  - `public.ajukan_pesanan_langsung_v2`: menjalankan simpan draf dan pengajuan dalam satu transaksi, idempoten per kunci dan sidik input;
  - eksekusi hanya untuk `service_role`.
- Route chat dan foto memakai `Idempotency-Key` untuk kunci pesan masuk; retry dengan kunci sama tidak memproses pesan dua kali.

### Catatan idempotensi dan batas

- Kunci divalidasi `lib/db/respons.ts` (`1..128`, karakter `A-Za-z0-9._:-`). Isi berbeda dengan kunci sama menghasilkan `kunci_berbeda` dari RPC.
- Efek samping setelah commit (pesan masuk, push, kirim balasan) belum memiliki outbox transaksional. Retry setelah respons sukses aman untuk pesan masuk karena unique index kanal, tetapi kegagalan di tengah pengiriman balasan dapat membuat balasan tidak terkirim pada retry berikutnya. Ini perlu ditinjau di fase berikutnya.
- Route chat/foto menerima kunci dari header; klien chat belum menyimpan kunci yang sama untuk percobaan ulang manual setelah gangguan jaringan.
- Validasi harga/stok tetap dilakukan dua lapis: aplikasi (`siapkanDraf`) dan database (`simpan_draf_v2`/`ajukan_pesanan_v2`).

## Verifikasi yang belum dilakukan

Sesuai instruksi sesi, tidak ada tes, lint, typecheck, build, SQL, atau model yang dijalankan. Sebelum rilis, jalankan minimal:

- tes unit `lib/agen/uji/pesan-langsung.test.ts` dan `alat-toko.test.ts`;
- migrasi SQL di lingkungan sementara dari basis yang setara produksi;
- uji RPC: total cocok, `harga_berubah`, retry kunci sama, `kunci_berbeda`, retry paralel, stok berubah, versi draf berubah;
- uji route pesan: respons kontrak, tidak ada pesan/notifikasi ganda saat retry;
- audit Telegram sebelum/sesudah migrasi.

## Risiko dan sisa pekerjaan

1. Terapkan kedua migrasi baru secara manual di produksi setelah review; jangan jalankan replay migrasi 08-15.
2. Tinjau ulang `simpanDraf`/`ajukanPesanan` untuk jalur agen chat: keduanya masih membuat UUID acak per panggilan, sehingga idempotensi end-to-end chat belum sekuat jalur pesanan langsung.
3. Pertimbangkan outbox untuk notifikasi dan balasan keluar.
4. Perbarui dokumentasi kontrak/API dan lakukan verifikasi runtime sebelum menyatakan fase selesai.
