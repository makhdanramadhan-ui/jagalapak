# Phase 4.1 — perbaikan kolom `produk.satuan`

**Status — pemulihan katalog selesai.** Audit akhir yang dijalankan pemilik di Supabase SQL Editor lulus untuk objek yang diperiksa. Riwayat migrasi CLI masih perlu direkonsiliasi sebelum penerapan otomatis berikutnya.

## Hasil produksi

Sebelum perbaikan, kedua API katalog mengembalikan HTTP 500 walaupun layanan kesehatan merespons 200. Pemeriksaan kolom menghasilkan galat PostgreSQL 42703. Audit pemilik mengonfirmasi `public.produk.satuan` belum ada.

Pemilik menerapkan perubahan warna dan Telegram (11–12), satuan (15), [notifikasi (08–10)](../supabase/editor-notifikasi-08-10.sql), serta [fungsi penghapusan (13–14)](../supabase/editor-penghapusan-13-14.sql) secara manual. Fungsi penghapusan tidak dipanggil saat pemasangan.

| Pemeriksaan | Hasil |
|---|---|
| API produksi | `/api/health` dan kedua katalog kembali HTTP 200. Kue Bunda menampilkan 4 produk dan Dapur Rani 3 produk. Ketujuh produk memiliki atribut satuan. |
| Objek | Keenam daftar temuan kosong. Tidak ada tabel, kolom kritis atau fungsi yang hilang dalam cakupan audit. Tidak ditemukan tabel publik tanpa RLS atau hak akses yang ditandai oleh kueri. |
| Fungsi hapus | Kedua fungsi tersedia. Di antara tiga peran aplikasi yang diperiksa, hanya `service_role` memiliki hak eksekusi. Ketiga penanda perlindungan versi 14 terdeteksi pada fungsi toko. Penanda itu tidak berlaku untuk fungsi produk. |
| Satuan | Tipe `text NOT NULL DEFAULT ''` dan batas 20 karakter tervalidasi. Seluruh 26 produk memiliki satuan kosong, tanpa NULL atau nilai terlalu panjang. Isi satuan sesuai produk bila diperlukan. |
| Riwayat | Tabel `supabase_migrations.schema_migrations` tidak ditemukan. Status versi tercatat tidak dapat dijadikan bukti migrasi mana yang sudah dijalankan. |

Audit ini memeriksa metadata dan agregat. Perilaku lintas toko, pengiriman push nyata dan penghapusan data produksi tidak diuji dalam audit ini.

## Kondisi khusus pada skema lain

Pengujian lokal membuktikan migrasi `20270115000000_satuan_produk.sql` memiliki celah. Jika kolom `satuan` belum ada, migrasi membuat kolom `text NOT NULL DEFAULT ''` beserta check 20 karakter. Jika kolom sudah dibuat manual, `ADD COLUMN IF NOT EXISTS` mengabaikan seluruh definisi kolom maupun constraint. Akibatnya kolom dapat tetap nullable, tanpa default, dan tanpa batas panjang. Hal ini ditemukan dalam uji skema PostgreSQL sementara, bukan dari perubahan langsung pada database production.

## Pemulihan opsional untuk skema lama

Draf versi 16 tidak diterapkan dan tidak menjadi bagian dari rantai migrasi. [Skrip pemulihan manual](../scripts/fase-4.1/perbaiki-satuan-manual.sql) berada di luar folder migrasi. Gunakan hanya setelah memeriksa audit dan menyiapkan pemulihan data jika skema lama masih menyimpang.

Skrip menerima kolom yang belum ada, kolom teks atau varchar. Nilai NULL menjadi string kosong. Jika ada satuan lebih dari 20 karakter, transaksi dibatalkan agar pemilik bisa menentukan koreksi tanpa kehilangan informasi. Skrip mengambil kunci eksklusif pada tabel produk selama transaksi.

## Tindak lanjut

Gunakan [audit SQL Editor](../supabase/audit-editor-fase-4-1.sql) untuk membaca empat bagian hasil dalam satu tabel. Versi [audit transaksi baca-saja](../supabase/audit-skema-fase-4-1.sql) tersedia untuk klien yang menampilkan beberapa hasil.

Kolom produksi sudah sesuai kontrak melalui versi 15. Tidak ada migrasi tambahan yang perlu dijalankan untuk kolom ini. Cocokkan skema aktual dengan setiap versi sebelum mencatat riwayat. Hindari menjalankan ulang seluruh migrasi atau menandai versi sebagai diterapkan hanya berdasarkan audit sebagian.

## Verifikasi

Sebelum perapian PR, OpenCode melaporkan 253 tes unit, lint, pemeriksaan tipe, lima jalur migrasi, 14 kelompok perilaku RPC dan uji PostgreSQL sementara lulus. Hasil itu berlaku untuk draf awal. Skrip uji sekarang memeriksa penolakan nilai panjang serta keutuhan data setelah pembatalan. Versi revisi belum dijalankan ulang. Tidak ada pengujian model nyata atau pengulangan integrasi Docker pada fase ini.

## Berkas terkait

- [Migrasi satuan 15](../supabase/migrations/20270115000000_satuan_produk.sql)
- [Audit skema Phase 4.1](../supabase/audit-skema-fase-4-1.sql)
- [Uji migrasi Phase 4.1](../scripts/fase-4.1/uji.mjs)
- [Prosedur database dan deployment](../supabase/README.md)
- [Kontrak backend v2](kontrak-backend-v2.md)
