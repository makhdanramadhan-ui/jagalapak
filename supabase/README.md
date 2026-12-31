# Database Kuelola

[Migrasi awal](migrations/20261231060000_jagalapak.sql) mengikuti [kontrak tim](../docs/kontrak.md) dan desain fase 0 di commit `89909d7`. Satu transaksi membuat 10 tabel aplikasi, hak akses, trigger, fungsi, bucket foto dan publikasi Realtime. [Migrasi kedua](migrations/20270101000000_instagram_pembayaran_notifikasi.sql) menambah kanal `instagram`, cara bayar, jam dan pengantaran pesanan, tabel `bukti_bayar` dan `langganan_notifikasi`, serta bucket tertutup `bukti`. [Migrasi ketiga](migrations/20270102000000_tampilan_dan_jarak.sql) menyiapkan kolom gaya toko, urutan kue, dan ongkir per kilometer. Keduanya aman dijalankan ulang. Data uji hanya ada di folder `uji`.

## Uji tanpa menyentuh proyek Supabase

Jalankan dari akar repo dengan Node 24 dan PostgreSQL yang menyediakan `initdb`, `pg_ctl` dan `psql`. Contoh PowerShell untuk PostgreSQL 18 di Windows

```powershell
$env:PG_BIN = 'C:\Program Files\PostgreSQL\18\bin'
node supabase/uji/jalankan.mjs
```

Setiap proses membuat klaster kosong di direktori sementara, memakai sandi acak dan hanya menerima koneksi lokal. Proses berhenti dan klaster dibersihkan setelah uji. Skrip tidak membaca `.env.local`. Jangan menjalankan berkas dalam `uji` di SQL Editor Supabase.

Skrip memeriksa urutan, tipe dan kewajiban isi 122 kolom, hak akses, data dua toko, status pesanan, aturan tanggal WIB, draf, batas angka dan kuota. Dua sesi PostgreSQL saling menunggu kunci untuk menguji persetujuan dan kapasitas. Skema Auth dan Storage serta publikasi Realtime disimulasikan di PostgreSQL.

Data demo ada di `contoh`: `riwayat.sql` untuk penjualan dan kalender, `bayar.sql` untuk rekening fiktif.

Untuk ikut menguji relasi agen melalui HTTP, instal PostgREST di luar repo. Contoh berikut memakai PostgREST 14.18. Sesuaikan lokasi program.

```powershell
$env:PATH = "$env:PG_BIN;$env:PATH"
$env:POSTGREST_BIN = 'C:\alat\postgrest.exe'
node supabase/uji/jalankan.mjs
```

## Terapkan dahulu ke proyek Supabase uji kosong

1. Pastikan target proyek uji benar, masih kosong, tidak ada akun penjual lama, dan belum ada bucket `foto`. Trigger pendaftaran hanya membuat toko untuk akun baru. Jangan membuka skema `private` melalui Data API.
2. Buka PowerShell di akar repo. Jika belum ada konfigurasi CLI di folder `supabase` (`config.jsonc`, `config.json` atau `config.toml`), jalankan `npx supabase@3.8.0 init` sekali. Login dengan akun yang berhak melakukan migrasi. Masukkan kode verifikasi dan sandi database hanya di prompt resmi.
3. Ganti `REF_PROYEK_UJI` dengan bagian setelah `/project/` pada URL dashboard proyek uji. [Supabase CLI v3](https://supabase.com/docs/reference/cli/supabase-db-push) memakai database lokal secara bawaan. Target Cloud ditentukan secara eksplisit di setiap perintah.

```powershell
npx supabase@3.8.0 login
$ref = "REF_PROYEK_UJI"
npx supabase@3.8.0 db push --remote=$ref --skip-vault --dry-run
```

4. Pastikan baris `Target` menunjuk ke proyek uji dan hanya `20261231060000_jagalapak.sql` yang akan diterapkan. Jalankan dua perintah berikut satu per satu di terminal yang sama. Konfirmasi perintah pertama setelah memeriksa target. Perintah kedua harus menampilkan versi `20261231060000` di kolom lokal dan remote. Jika ada benturan, hentikan dan periksa penyebabnya tanpa menghapus data.

```powershell
npx supabase@3.8.0 db push --remote=$ref --skip-vault
npx supabase@3.8.0 migration list --remote=$ref
```

5. Jalankan [verifikasi.sql](verifikasi.sql) melalui SQL Editor. Tujuh hasil harus bernilai `true`. Pemeriksaan ini hanya membaca konfigurasi.
6. Daftarkan dua akun fiktif melalui Supabase Auth. Pastikan masing-masing mendapat satu toko. Uji akses dari dua sesi login, penolakan tulis langsung, Realtime untuk pesanan dan pelanggan, serta penolakan daftar dan unggah langsung ke bucket. Uji URL publik untuk satu foto fiktif yang diunggah melalui jalur tepercaya. Ulangi di proyek uji kosong sebelum menerapkan ke proyek yang melayani pengguna.

## Hal yang perlu dijaga saat integrasi

- Klien `authenticated` hanya membaca data miliknya melalui RLS. Server memverifikasi pemilik dan menyaring setiap operasi berdasarkan toko. Kunci server melewati RLS. Jangan menerima identitas pemilik atau toko dari body permintaan.
- Server membuka toko setelah memeriksa kesiapan pemilik. Saat mengubah produk dan membuka toko dalam transaksi yang sama, kunci toko dahulu. Tim agen perlu memeriksa status persiapan dalam transaksi penulisan pendamping.
- `private.simpan_draf(toko, pelanggan, tanggal, catatan, item)` menerima array JSON berisi `produk_id`, `jumlah` dan `detail`. Kegagalan satu item membatalkan seluruh penggantian. Tim 3 masih memakai beberapa permintaan terpisah. Sepakati sambungan transaksional sebelum beralih. Pencatatan revisi konfirmasi pelanggan belum termasuk migrasi awal.
- Panggil `setujui_pesanan(p_toko_id, p_pesanan_id)` sebagai `service_role` pada isolasi `READ COMMITTED`. RPC mengembalikan UUID pesanan. Kirim nota sesudah transaksi berhasil. Jika pengiriman gagal, ulangi pengiriman saja. Kanal `uji` tetap diperiksa tanpa mengurangi stok atau memakai slot. Keluarkan kanal itu dari laporan.
- `pakai_kuota(p_kunci, p_batas, p_jendela_detik)` mengembalikan `false` saat habis. Server menentukan kunci dari operasi, toko, dan sesi tanpa menyertakan nomor telepon mentah. Untuk pemeliharaan, jadwalkan pembersihan sebagai pemilik database saat sistem operasional.
- Foto memakai jalur `toko_id/produk_id/uuid.ext`. Server memeriksa kepemilikan dan isi file JPG, PNG atau WebP hingga 4 MiB. URL yang diketahui dapat dibaca siapa saja.

Contoh pembersihan kuota yang sudah kedaluwarsa

```sql
delete from private.kuota
where mulai + make_interval(secs => jendela_detik) <= now();
```
