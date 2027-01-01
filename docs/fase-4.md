# Phase 4 — Core Backend API

Branch `backend/fase-4` mulai dari `61ff3f9`. Pekerjaan di bawah ini masih berupa perubahan working tree dan belum di-commit.

## Cakupan

Phase 4 menyediakan endpoint inti yang dipakai halaman penjual dan katalog:

| Area | Endpoint |
| --- | --- |
| Toko | `GET/PATCH /api/toko-saya`, `POST /api/toko-saya/buka`, `POST /api/toko-saya/logo`, `POST /api/toko-saya/qris` |
| Produk | `GET/POST /api/produk`, `PATCH/DELETE /api/produk/[id]`, `POST /api/produk/[id]/foto` |
| Katalog | `GET /api/toko/[slug]` |
| Pengetahuan | `GET/PUT /api/pengetahuan`, `DELETE /api/pengetahuan/[id]` |

Endpoint tersebut sudah tersedia sejak phase sebelumnya. Phase 4 melanjutkan dengan mengintegrasikan kolom `satuan` dari pekerjaan rekan dan memeriksa ulang validasi, hak akses, serta dokumentasi kontraknya.

## Perubahan

- Menggabungkan perubahan `satuan` dari `origin/satuan-harga` ke working tree `backend/fase-4`: tipe `Produk.satuan`, skema Zod, `lib/satuan.ts`, komponen `HargaKue`, formulir kue penjual, tampilan katalog/pesanan, alat agen, dan tes alat agen.
- Menambahkan berkas yang belum ikut terbawa: migrasi `20270107000000_satuan_produk.sql`, pembaruan contoh data `supabase/contoh/isi.mjs`, dan pembaruan kontrak di `docs/kontrak.md`.
- Menambahkan baris kolom `satuan` pada tabel `produk` di kontrak.
- Menyelesaikan konflik pada prompt `lib/agen/agen-pendamping.ts` dengan mempertahankan aturan jenis kue, aturan satuan, dan aturan koreksi harga/nama/stok.
- Menambahkan `lib/satuan.test.ts` untuk normalisasi awalan `per`/garis miring, batas 20 karakter, format harga, dan format jumlah.
- Audit endpoint memastikan rute penjual memakai `untukPenjual` (pemeriksaan sesi, Origin, dan kepemilikan toko), input memakai skema ketat, galat dipetakan lewat `GalatApi`, dan katalog hanya mengembalikan produk aktif.
- `GET /api/toko/[slug]` mengembalikan `Produk[]` melalui `select("*")`, sehingga `satuan` otomatis tersedia bagi frontend tanpa perubahan bentuk respons.

## Pemeriksaan yang dijalankan

| Pemeriksaan | Hasil |
| --- | --- |
| `npm.cmd run typecheck` | Lulus setelah penyelesaian konflik prompt. |
| `npm.cmd run lint` | Lulus tanpa error. |
| `npm.cmd test` | 232/232 tes lulus dalam 26 berkas. |
| `node scripts/fase-2/migrasi.mjs` | Lulus matriks migrasi v2: kosong, dasar, dasar_instagram, pembayaran, pembayaran_tampilan; skema target setara. |
| `node scripts/fase-2/perilaku.mjs` | 14/14 kelompok perilaku RPC lulus. |
| `npm.cmd run build` | Lulus dengan `NEXT_FONT_GOOGLE_MOCKED_RESPONSES=scripts/fase-1/font.cjs`; `BUILD_EXIT=0`. |
| `git diff --check` | Tidak ada galat spasi atau penanda konflik. |

## Keterbatasan

- Uji integrasi Docker (`stack.mjs transaksi`) tidak dijalankan ulang pada kelanjutan Phase 4 karena pengguna meminta tidak mengulang percobaan yang sebelumnya timeout. Perubahan `satuan` baru diverifikasi lewat unit test, matriks migrasi PostgreSQL sementara, uji perilaku RPC, typecheck, lint, dan build.
- Migrasi `20270107000000_satuan_produk.sql` belum diterapkan ke Supabase production.
- Perubahan Phase 4 belum di-commit atau di-push; deployment Vercel PR #47 masih menunggu penyebab kegagalan dari log teman.
- Langkah model (`test:model`) tidak dijalankan sesuai aturan proyek, sehingga perilaku agen dengan model nyata belum diuji ulang.
