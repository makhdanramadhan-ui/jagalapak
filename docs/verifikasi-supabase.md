# Memeriksa koneksi Vercel ke Supabase

`GET /api/health` adalah pemeriksaan sementara untuk fase 1.5. Setiap permintaan memeriksa Supabase Auth dengan kunci publik dan membaca deskripsi Data API dengan kunci server. Pemeriksaan tidak membutuhkan tabel aplikasi, tidak mengubah data, dan tidak menyimpan hasil di cache.

## Cara mengecek

1. Pastikan versi yang di-deploy memuat `app/api/health/route.ts`. Di Vercel, periksa bahwa `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` dan `SUPABASE_SERVICE_ROLE_KEY` berlaku untuk **Production** dan berasal dari proyek Supabase yang sama. Simpan kunci server sebagai **Secret**. Setelah mengubah variabel, deploy ulang versi yang memuat endpoint.
2. Buka [pemeriksaan produksi](https://jagalapak.vercel.app/api/health). Untuk pengujian di komputer sendiri, jalankan `npm run dev` dan buka [pemeriksaan lokal](http://localhost:3000/api/health).
3. Pastikan respons produksi berstatus HTTP 200 dengan isi berikut.

```json
{"data":{"status":"ok","supabase":"connected","environment":"production"}}
```

Nilai `environment` mengikuti `VERCEL_ENV`. Nilai `preview` menunjukkan deployment pratinjau. Nilai `local` berarti variabel itu tidak tersedia. Untuk memastikan proyek tujuan, cocokkan waktu permintaan dengan catatan `/auth/v1/settings` dan `/rest/v1/` di **Logs → API Gateway** proyek Supabase JagaLapak.

| Hasil | Yang perlu diperiksa |
| --- | --- |
| 404 | Pastikan domain mengarah ke deployment yang memuat endpoint. Redeploy versi lama tidak menambahkan kode baru. |
| 503 dengan kode `supabase_tidak_tersedia` | Periksa URL proyek, kedua kunci, status layanan dan akses ke Data API. Pemeriksaan berhenti setelah lima detik. Jangan menyertakan kunci dalam laporan. |

Hasil 200 membuktikan bahwa kedua layanan dapat diakses dari lingkungan tersebut. Hak baca dan tulis tabel, pemisahan data antartoko, serta alur login penjual perlu diuji setelah migrasi. Hapus endpoint dan tesnya setelah verifikasi selesai agar permintaan publik tidak terus memakai kuota Supabase.
