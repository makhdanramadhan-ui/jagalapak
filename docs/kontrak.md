# Kontrak bersama

Acuan nama tabel, status, fungsi, dan endpoint. Kalau ada yang perlu diubah, ubah file ini dulu lewat PR dan kabari tim sebelum mengubah kode.

## Status pesanan

```mermaid
stateDiagram-v2
    [*] --> draf: agen menyusun
    draf --> menunggu: pelanggan setuju
    draf --> dibatalkan: pelanggan batal
    menunggu --> dibatalkan: pelanggan batal
    menunggu --> disetujui: pemilik menerima
    menunggu --> ditolak: pemilik menolak
    disetujui --> selesai: pesanan diambil
```

- `langsung`: stok dipotong saat pemilik menerima, bukan saat draf dibuat.
- `booking`: wajib punya `tanggal_ambil` dan tidak memotong stok.
- Pemeriksaan status, pemotongan stok, dan perubahan status berjalan dalam satu transaksi database. Kalau stok kurang, tidak ada yang berubah.

## Tabel

| Tabel | Kolom |
| --- | --- |
| `produk` | `id`, `nama`, `deskripsi`, `kategori`, `harga`, `stok`, `foto_url`, `aktif` |
| `pelanggan` | `id`, `kanal` (`whatsapp` atau `simulator`), `id_kanal`, `nama` |
| `pesan` | `id`, `pelanggan_id`, `arah` (`masuk` atau `keluar`), `isi`, `wa_message_id` (unik, boleh kosong), `status_kirim`, `dibuat_pada` |
| `pesanan` | `id`, `kode`, `pelanggan_id`, `jenis`, `status`, `tanggal_ambil`, `total`, `catatan`, `alasan_tolak`, `token_nota`, `dibuat_pada`, `diputuskan_pada` |
| `pesanan_item` | `id`, `pesanan_id`, `produk_id`, `nama_produk`, `harga_satuan`, `jumlah` |
| `tanggal_tutup` | `tanggal`, `alasan` |
| `jejak_agen` | `id`, `pelanggan_id`, `pesanan_id`, `alat`, `masukan`, `hasil`, `durasi_ms`, `dibuat_pada` |

Harga dan total disimpan sebagai bilangan bulat rupiah. Nama dan harga produk disalin ke `pesanan_item` supaya nota lama tidak berubah saat harga naik.

## Alat agen

| Alat | Masukan | Hasil |
| --- | --- | --- |
| `cari_produk` | `kata_kunci` | Produk aktif beserta harga dan stok |
| `cek_stok` | `produk_id`, `jumlah` | Cukup atau tidak, serta sisa stok |
| `cek_jadwal_booking` | `tanggal` | Tanggal tutup atau tidak, dan jumlah booking yang sudah diterima |
| `simpan_draf` | `jenis`, `item[]`, `tanggal_ambil`, `catatan` | Draf dan total yang dihitung server |
| `ajukan_pesanan` | `pesanan_id` | Status menjadi `menunggu` |
| `batalkan_pesanan` | `pesanan_id` | Status menjadi `dibatalkan` |
| `teruskan_ke_pemilik` | `alasan` | Percakapan ditandai perlu dibalas pemilik |

`pelanggan_id` diisi server dari percakapan yang sedang berjalan, tidak pernah dari model. Agen hanya bisa membuka pesanan milik pelanggan itu.

## Fungsi antarmodul

```ts
type HasilAgen = { balasan: string; pesananId?: string };

jalankanAgen(input: { pelangganId: string; pesan: string }): Promise<HasilAgen>;
kirimPesan(input: { pelangganId: string; isi: string }): Promise<void>;
kirimNota(pesananId: string): Promise<void>;
kirimPenolakan(pesananId: string): Promise<void>;
```

| Fungsi | Lokasi |
| --- | --- |
| `jalankanAgen` | `lib/agen` |
| `kirimPesan`, `kirimNota`, `kirimPenolakan` | `lib/whatsapp` |

Pelanggan dengan kanal `simulator` memakai fungsi yang sama. Pesannya disimpan ke tabel `pesan` tanpa dikirim ke WhatsApp.

## Endpoint

Respons sukses berbentuk `{ "data": ... }`, sedangkan gagal berbentuk `{ "error": { "code": "...", "message": "..." } }`.

| Endpoint | Akses |
| --- | --- |
| `GET`, `POST /api/produk` | Pemilik |
| `PATCH`, `DELETE /api/produk/[id]` | Pemilik |
| `GET /api/pesanan?status=&jenis=&tanggal=` | Pemilik |
| `GET /api/pesanan/[id]` | Pemilik, termasuk item, percakapan, dan jejak agen |
| `POST /api/pesanan/[id]/setujui` | Pemilik, `409 stok_kurang` bila stok tidak cukup |
| `POST /api/pesanan/[id]/tolak` | Pemilik, wajib menyertakan `alasan` |
| `POST /api/pesanan/[id]/selesai` | Pemilik |
| `GET`, `POST`, `DELETE /api/tanggal-tutup` | Pemilik |
| `GET /api/ringkasan?dari=&sampai=` | Pemilik |
| `GET /api/katalog` | Publik |
| `POST /api/coba` | Publik, dibatasi per sesi dan IP |
| `GET`, `POST /api/whatsapp/webhook` | Meta, tanda tangan diperiksa |

## Pembagian folder

| Folder | Bagian |
| --- | --- |
| `app/dashboard`, `app/masuk`, `components/ui` | Dashboard |
| `app/api` selain `coba` dan `whatsapp`, `lib/db`, `supabase` | Backend |
| `lib/agen` | Agen AI |
| `lib/whatsapp`, `app/api/whatsapp`, `app/api/coba`, `app/coba`, `app/katalog`, `app/nota` | WhatsApp dan halaman pelanggan |
