# Fase 5.3: revisi pesanan dan pembatalan

Status: perubahan ada di working tree branch `backend/fase-5-1-2`, belum di-commit dan belum diuji runtime. Semua pemeriksaan hanya statis (`git diff`, `git diff --check`, inspeksi kode, review SQL manual). Tidak ada tes, lint, typecheck, build, SQL, atau model yang dijalankan.

## Dependensi

- Fase 5.1 (`20270117000000_telegram_pilihan_toko.sql`) dan Fase 5.2 (`20270118000000_pesanan_langsung_atomic.sql`) harus sudah ada.
- Produksi manual sudah sampai `20270115000000_satuan_produk.sql`; jangan replay migrasi 08-15.
- Migrasi baru: `supabase/migrations/20270119000000_revisi_pembatalan.sql`, aditif dan aman untuk data lama.

## Perubahan

### Basis data dan RPC

- Menambah kolom aditif `kasus_pesanan.keputusan_pembatalan`, `alasan_penjual`, `pesan_persetujuan_id` beserta check constraint dan partial index `kasus_pembatalan_terbuka`.
- `private.hentikan_pekerjaan(toko,pesanan)`: memindahkan pekerjaan `siap`/`berjalan` ke `perlu_cek` dengan penanda `pesanan_dibatalkan`.
- `private.lepas_alokasi(toko,pesanan,pulihkan_stok)`: melepas reservasi `ditahan`/`digunakan`; stok yang sudah dipotong saat produksi dikembalikan sekali bila `pulihkan_stok = true`; slot dilepas; membuat notifikasi `stok_perlu_dicek:<pesanan>`.
- `public.batalkan_pesanan_v2(toko,pesanan,pelanggan,aktor,kunci,versi)`:
  - memvalidasi aktor `agen:<pelanggan>` atau `pelanggan:<pelanggan>`, versi, dan idempotensi;
  - langsung membatalkan hanya draf, pesanan `menunggu` tanpa bukti/produksi, atau pesanan `disetujui` di muka yang belum ditagih/belum ada bukti dan belum produksi;
  - membatalkan langsung: menutup usulan revisi menjadi `gugur`, membatalkan pembayaran, melepas alokasi, menghentikan pekerjaan, mengisi `dibatalkan_pada`, mencabut `nota_terkirim`, dan mencatat riwayat;
  - selain itu membuat/menemukan kasus `pembatalan` terbuka, menaikkan versi pesanan, mencatat riwayat, dan membuat notifikasi penjual `perlu_tindakan`;
  - pesanan selesai/ditolak ditolak; pesanan yang sudah dibatalkan mengembalikan hasil yang sama.
- `public.putuskan_pembatalan_v2(...)`: khusus aktor `penjual:<toko>`.
  - `tolak`: menutup kasus dan menaikkan versi.
  - `jadwal_ulang`: memerlukan `tanggal_ambil`, `jam_ambil`, dan `pesan_persetujuan_id`; pesan harus pesan masuk milik pelanggan yang sama, dibuat setelah kasus, dan memuat tanggal serta jam baru; memvalidasi tanggal/jam/hari buka/kapasitas slot, memindahkan atau membuat reservasi slot, lalu memperbarui jadwal.
  - `batalkan`: memerlukan `dana_diterima` dan `nominal_refund` (boleh nol), memvalidasi dana terhadap total dan refund yang sudah tercatat, membuat `refund` tertunda bila nominal positif, membatalkan pembayaran, memulihkan stok/slot, menghentikan pekerjaan, memperbarui pesanan, mencatat riwayat, dan membuat notifikasi terkait pelanggan.
- Eksekusi hanya untuk `service_role`; `public`, `anon`, dan `authenticated` dicabut.

### Agen pelanggan dan idempotensi

- `lib/agen/penyimpanan.ts`: menambah tipe dan method `usulRevisi`, `jawabRevisi`, `batalkanPesanan`; `simpanDraf`/`ajukanPesanan` menerima kunci opsional.
- `lib/agen/penyimpanan-supabase.ts`: memanggil RPC baru dengan pemeriksaan kepemilikan `toko_id` dan `pelanggan_id`; memakai kunci yang diberikan atau UUID acak (kompatibilitas pemanggil lama).
- `lib/agen/uji/penyimpanan-memori.ts`: implementasi sepadan untuk tes.
- `lib/agen/alat-toko.ts`:
  - `usul_revisi(kode,versi,rincian)` memvalidasi produk, detail wajib, dan stok lalu memanggil `revisi_pesanan_v2` aksi `usul`, mengembalikan `revisi_id`, `versi`, `total`, dan status;
  - `jawab_revisi(revisi_id,versi,keputusan)` menerima `terima`/`buang` dan menolak jawaban pada pesan yang sama dengan pengusulan;
  - `batalkan_pesanan(kode,versi)` tidak lagi berupa stub; pesanan yang masuk kasus mengembalikan penanda agar agen tidak mengklaim sudah dibatalkan;
  - kunci operasi diturunkan secara deterministik dari `pemicu.id` pesan masuk dan isi panggilan, sehingga retry pemrosesan pesan yang sama memakai kunci idempotensi yang sama untuk `simpan_draf`, `ajukan_pesanan`, `usul_revisi`, `jawab_revisi`, dan `batalkan_pesanan`.
- `lib/agen/agen-toko.ts`: meneruskan `pemicu.id` sebagai `kunciPesan`, menambah aturan klaim, dan menambah instruksi konfirmasi pembeli sebelum pembatalan serta larangan menerapkan revisi pada pesan yang sama.

### API dan dashboard penjual

- `POST /api/pesanan/[id]/pembatalan` (`app/api/pesanan/[id]/pembatalan/route.ts`): validasi Zod ketat untuk tiga keputusan sesuai kontrak, wajib `Idempotency-Key`, aktor penjual, lalu mengembalikan `PesananDetail`.
- `lib/db/pesanan.ts`: menambah `putuskanPembatalan`.
- Dashboard `app/dashboard/pesanan/[id]/detail-pesanan.tsx`:
  - menampilkan versi pesanan dan usulan revisi terkini;
  - menahan tombol persetujuan/aksi lanjutan saat revisi atau kasus pembatalan terbuka;
  - menampilkan formulir keputusan pembatalan (`tolak`, `jadwal_ulang` dengan pilihan pesan pelanggan, `batalkan` dengan dana diterima dan nominal refund);
  - menjelaskan bahwa refund dicatat tertunda dan transfer tidak otomatis.

### Audit

`supabase/audit-revisi-pembatalan-fase-5-3.sql` adalah audit baca-saja: metadata kolom/index/hak fungsi dan agregat jumlah revisi terbuka, kasus pembatalan terbuka/ganda, refund pembatalan, serta kesiapan data pembatalan manual.

## Panduan SQL manual

1. Jalankan `supabase/audit-revisi-pembatalan-fase-5-3.sql` sebelum migrasi untuk mencatat kondisi awal.
2. Pastikan migrasi 17 dan 18 sudah diterapkan.
3. Terapkan `supabase/migrations/20270119000000_revisi_pembatalan.sql` di SQL Editor production.
4. Jalankan audit yang sama setelah migrasi. Yang diharapkan: tiga kolom ada, index ada, kedua fungsi ada, `anon`/`authenticated` tidak boleh eksekusi, `service_role` boleh, revisi terbuka pada pesanan bukan `menunggu` nol, dan kasus pembatalan ganda nol.
5. Jangan replay migrasi 08-15.

## Risiko dan batas

- Belum ada outbox transaksional untuk balasan agen, pengiriman notifikasi keluar, atau push; kegagalan setelah commit masih dapat memengaruhi retry.
- Konfirmasi pembatalan oleh pelanggan diwajibkan melalui instruksi agen, bukan field khusus pada signature `batalkan_pesanan(kode,versi)` sesuai kontrak.
- Validasi `jadwal_ulang` memastikan pesan pelanggan memuat tanggal dan jam baru, tetapi tidak memastikan secara semantik bahwa kalimat tersebut adalah persetujuan; penjual tetap memilih pesan secara eksplisit.
- Refund tidak mentransfer dana; hanya mencatat kewajiban tertunda. Jalur pencatatan bukti transfer refund sudah ada terpisah.
- `pesan_persetujuan_id` sengaja tanpa foreign key agar retensi pesan tidak terhalang; validasi keberadaan dilakukan saat keputusan.
- Perubahan ini belum diuji runtime; lihat daftar verifikasi di bawah.

## Verifikasi yang belum dilakukan

- Tes unit: `lib/agen/uji/alat-toko.test.ts`, `agen.test.ts`, serta tes penyimpanan memori (perlu tes baru untuk revisi/pembatalan).
- Tes kontrak route pembatalan untuk tiga keputusan, validasi field, versi usang, idempotensi, dan aktor salah.
- Uji migrasi dari basis setara production: data lama, constraint, grant, RPC langsung vs kasus, penolakan pesanan selesai/ditolak, refund nol/positif, stok `ditahan` vs `digunakan`, slot, riwayat, notifikasi.
- Uji idempotensi chat: retry pesan yang sama tidak menggandakan pesanan/revisi/kasus.
- Lint, typecheck, dan build.
