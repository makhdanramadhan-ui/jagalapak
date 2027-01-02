# Handoff Rekan AI — Kuelola Phase 5

Dokumen acuan cepat untuk agen/rekan AI yang melanjutkan pengembangan di repo `kuelola`.

## Kontrak input dan output utama

- **Semua rute penjual** (`POST /api/pesanan/[id]/...`): wajib header `Idempotency-Key` (UUID v1–v8), body JSON ketat (`.strict()`) dengan `versi` integer positif (kecuali multipart `refund/[refundId]/bukti`), dan mengembalikan `{ "data": PesananDetail }` atau `{ "error": { "code", "message" } }`.
- **Pelanggan publik:**
  - `POST /api/toko/[slug]/pesan` (`MasukanPesanan` dengan `total_dikonfirmasi` termasuk ongkir) → `{ diajukan: true, kode, versi, status: "menunggu" }`.
  - `GET /lacak/[token]` → halaman status publik (tanpa `alamat_antar`, bukti, rekening, jejak, atau ID internal).
  - `GET /nota/[token]` & `GET /nota/[token]/pdf` → hanya saat `selesai` dan `lunas` dan `nota_sah_v2` bernilai `true`.

## Contoh percakapan sukses & gagal (sintetis)

- **Sukses revisi:**
  1. Pelanggan: *"Ubah brownies jadi 3 kotak ya."* → AI memanggil `usul_revisi(kode="JL-0042", versi=2, rincian=[...])` → mengembalikan `{ revisi_id, versi: 3, total: 150000 }` → AI menampilkan rincian & total baru lalu menunggu konfirmasi.
  2. Pelanggan: *"Oke setuju."* → AI memanggil `jawab_revisi(revisi_id, versi=3, keputusan="terima")` → pesanan diperbarui ke `total: 150000`.
- **Gagal/blokir:**
  - Pelanggan mengirim foto buram saat punya 2 tagihan aktif → `tinjau_foto_v2` menyimpan foto di bucket privat `bukti`, membuat `kasus_pesanan` `bukti_ambigu`, dan membalas meminta kode pesanan (`perlu_dibalas = true`).
  - AI mencoba memanggil `jawab_revisi` pada giliran pesan yang sama dengan `usul_revisi` → ditolak `409 status_tidak_sesuai` oleh penjaga `revisiBaru`.

## Aksi yang terlarang untuk AI

- **Dilarang keras** memberi AI alat untuk: menyetujui/menolak pesanan pelanggan tanpa perintah eksplisit penjual yang terikat `versi`, mengesahkan uang masuk (`periksa_bukti_v2`), mencatat transfer refund (`catat_refund_v2`), mengubah harga/stok produk langsung atas permintaan pembeli, atau menghapus toko.
- **Dilarang** memanggil `UPDATE/INSERT/DELETE` langsung ke tabel `pesanan`, `pesanan_item`, `bukti_bayar`, `pembayaran`, `reservasi`, `refund`, `mutasi_penjualan`, `revisi_pesanan`, atau `kasus_pesanan` dari luar RPC `*_v2`.

## Perubahan antarmuka & berkas penting

- Migrasi baru Phase 5: `20270117` (Telegram), `20270118` (pesanan langsung atomik), `20270119` (revisi & pembatalan), `20270120` (pemeriksaan bukti & sengketa), `20270121` (refund & notifikasi), `20270122` (pelacakan & token lacak).
- Pengujian CI: `.github/workflows/ci.yml` menjalankan `lint`, `typecheck`, `test`, `build`, serta `scripts/fase-2/migrasi.mjs`, `scripts/fase-2/perilaku.mjs`, `scripts/fase-4.1/uji.mjs`, dan `scripts/fase-5.7/uji.mjs`.

## Risiko dan pekerjaan tersisa

- Pastikan `20270121000000_refund_dan_omzet.sql` dan `20270122000000_pelacakan_dan_nota.sql` dijalankan di Supabase produksi bila belum diterapkan.
- Pembuatan *outbox* transaksional untuk pesan chat non-antrean serta persistensi kunci retry manual di klien chat dicatat sebagai pekerjaan pasca-Phase 5.
