import { z } from "zod";
import type { Kemajuan, Toko } from "@/lib/tipe";
import { temukanProduk } from "./cari-produk";
import { rupiah } from "@/lib/format";
import { rapikanNama, slugDariNama } from "./format";
import { GalatAlat } from "./galat";
import { NAMA_HARI, tulisHariBuka } from "./hari-buka";
import { LANGKAH_BOLEH_DILEWATI, susunKemajuan } from "./kemajuan";
import type { Penyimpanan, PerubahanToko } from "./penyimpanan";
import { buatAlat, type Alat } from "./putaran";

const HARGA_JANGGAL = 500;
const BATAS_HARGA = 100_000_000;
const TOMBOL_FOTO = /^pasang foto/i;

export type HasilSampingPendamping = { pilihan: string[]; tersimpan: string[] };

export async function ambilKemajuan(penyimpanan: Penyimpanan, tokoId: string): Promise<Kemajuan> {
  const [toko, produk, pengetahuan, adaPesananUji] = await Promise.all([
    penyimpanan.ambilToko(tokoId),
    penyimpanan.produkAktif(tokoId),
    penyimpanan.daftarPengetahuan(tokoId),
    penyimpanan.adaPesananUji(tokoId),
  ]);
  return susunKemajuan({ toko, produk, pengetahuan, adaPesananUji });
}

export async function slugUnik(penyimpanan: Penyimpanan, tokoId: string, nama: string): Promise<string> {
  const dasar = slugDariNama(nama);
  let slug = dasar;
  for (let urutan = 2; await penyimpanan.slugTerpakai(slug, tokoId); urutan += 1) slug = `${dasar}-${urutan}`;
  return slug;
}

function disebutPenjual(nilai: string, ucapan: string[]): boolean {
  const angka = nilai.replace(/\D/g, "");
  if (angka) return ucapan.some((u) => u.replace(/\D/g, "").includes(angka));
  const kata = new Set(ucapan.join(" ").toLowerCase().match(/[\p{L}']+/gu));
  return (nilai.toLowerCase().match(/[\p{L}']+/gu) ?? []).every((k) => kata.has(k));
}

export function buatAlatPendamping(
  penyimpanan: Penyimpanan,
  tokoId: string,
  ucapanPenjual: string[],
): { alat: Alat[]; samping: HasilSampingPendamping } {
  const samping: HasilSampingPendamping = { pilihan: [], tersimpan: [] };

  async function tokoPersiapan(): Promise<Toko> {
    const toko = await penyimpanan.ambilToko(tokoId);
    if (toko.status === "aktif") {
      throw new GalatAlat("toko_sudah_aktif", "Toko sudah buka. Arahkan penjual mengubahnya sendiri di dashboard.");
    }
    return toko;
  }

  async function langkahBerikutnya() {
    return (await ambilKemajuan(penyimpanan, tokoId)).berikutnya;
  }

  const alat = [
    buatAlat({
      nama: "simpan_profil",
      deskripsi: "Simpan data toko yang disebut penjual. Isi hanya yang disebutkan.",
      skema: z.object({
        nama: z.string().trim().min(1).max(80).optional(),
        deskripsi: z.string().trim().max(500).optional(),
        alamat: z.string().trim().max(300).optional(),
        jam_buka: z.string().trim().max(120).optional(),
        gaya_bahasa: z.enum(["santai", "sopan"]).optional().describe("Cara asisten bicara ke pembeli"),
        warna: z.enum(["cokelat", "merah", "hijau", "biru"]).optional(),
      }),
      jalankan: async (masukan) => {
        await tokoPersiapan();
        const perubahan: PerubahanToko = { ...masukan };
        if (masukan.nama) {
          perubahan.nama = rapikanNama(masukan.nama);
          perubahan.slug = await slugUnik(penyimpanan, tokoId, masukan.nama);
        }
        const toko = await penyimpanan.ubahToko(tokoId, perubahan);
        if (masukan.nama) samping.tersimpan.push(`Nama toko: ${toko.nama}`);
        if (masukan.alamat) samping.tersimpan.push(`Alamat: ${masukan.alamat}`);
        if (masukan.warna) samping.tersimpan.push(`Warna toko: ${masukan.warna}`);
        if (masukan.jam_buka) samping.tersimpan.push(`Jam buka: ${masukan.jam_buka}`);
        const { nama, deskripsi, alamat, jam_buka, gaya_bahasa, warna } = toko;
        return {
          toko: { nama, deskripsi, alamat, jam_buka, gaya_bahasa, warna },
          langkah_berikutnya: await langkahBerikutnya(),
        };
      },
    }),
    buatAlat({
      nama: "simpan_produk",
      deskripsi:
        "Simpan satu kue. Panggil sekali untuk setiap kue. Untuk mengubah kue yang sudah ada, sertakan produk_id. Harga dalam rupiah penuh: 50rb = 50000.",
      skema: z.object({
        produk_id: z.string().optional(),
        nama: z.string().trim().min(1).max(80),
        harga: z.number().int().min(1).max(BATAS_HARGA),
        cara_jual: z.enum(["siap", "preorder"]).describe("siap = sudah jadi, preorder = dibuat setelah dipesan"),
        stok: z.number().int().min(0).max(100_000).optional().describe("Hanya untuk kue siap"),
        deskripsi: z.string().trim().max(500).optional(),
        detail_wajib: z
          .array(z.string().trim().min(1).max(40))
          .max(6)
          .optional()
          .describe('Yang harus ditanyakan ke pembeli, contoh ["rasa", "tulisan di kue"]'),
      }),
      jalankan: async (masukan) => {
        await tokoPersiapan();
        if (masukan.harga < HARGA_JANGGAL) {
          throw new GalatAlat(
            "masukan_tidak_valid",
            `Harga ${rupiah(masukan.harga)} terlalu kecil. Tanyakan ke penjual apakah maksudnya ${rupiah(masukan.harga * 1000)}.`,
          );
        }
        const produk = await penyimpanan.produkAktif(tokoId);
        const lama = temukanProduk(produk, masukan.produk_id ?? masukan.nama) ?? temukanProduk(produk, masukan.nama);
        if (masukan.produk_id && !lama) throw new GalatAlat("tidak_ditemukan", "Kue itu tidak ada di toko ini.");

        const tersimpan = await penyimpanan.simpanProduk(tokoId, lama?.id ?? null, {
          nama: rapikanNama(masukan.nama),
          harga: masukan.harga,
          cara_jual: masukan.cara_jual,
          stok: masukan.stok ?? lama?.stok ?? 0,
          deskripsi: masukan.deskripsi ?? lama?.deskripsi ?? "",
          detail_wajib: masukan.detail_wajib ?? lama?.detail_wajib ?? [],
        });
        samping.tersimpan.push(`${tersimpan.nama}, ${rupiah(tersimpan.harga)}`);
        const { id, nama, harga, cara_jual, stok, detail_wajib } = tersimpan;
        return {
          produk: { id, nama, harga, cara_jual, stok, detail_wajib },
          langkah_berikutnya: await langkahBerikutnya(),
        };
      },
    }),
    buatAlat({
      nama: "hapus_produk",
      deskripsi: "Hapus kue yang salah masuk, hanya kalau penjual memintanya.",
      skema: z.object({ produk_id: z.string() }),
      jalankan: async ({ produk_id }) => {
        await tokoPersiapan();
        const produk = temukanProduk(await penyimpanan.produkAktif(tokoId), produk_id);
        if (!produk) throw new GalatAlat("tidak_ditemukan", "Kue itu tidak ada di toko ini.");
        await penyimpanan.nonaktifkanProduk(tokoId, produk.id);
        samping.tersimpan.push(`${produk.nama} dihapus`);
        return { dihapus: true };
      },
    }),
    buatAlat({
      nama: "simpan_jadwal",
      deskripsi: "Simpan hari dan jam buka, jarak minimal pemesanan, dan jumlah pesanan yang sanggup dibuat per hari.",
      skema: z.object({
        hari_buka: z.array(z.enum(NAMA_HARI)).min(1).optional().describe("Semua hari buka satu per satu, sesuai jawaban penjual"),
        jam: z.string().trim().max(60).optional().describe('Jam buka sampai tutup, contoh "08.00-17.00"'),
        minimal_hari_pesan: z.number().int().min(0).max(60).describe("H-1 = 1, H-3 = 3, bisa hari itu juga = 0"),
        kapasitas_harian: z.number().int().min(1).max(1000).optional().describe("Kosongkan kalau tidak dibatasi"),
      }),
      jalankan: async ({ hari_buka, jam, minimal_hari_pesan, kapasitas_harian }) => {
        await tokoPersiapan();
        const jam_buka = hari_buka && [tulisHariBuka(hari_buka), jam].filter(Boolean).join(", ");
        await penyimpanan.ubahToko(tokoId, {
          minimal_hari_pesan,
          kapasitas_harian: kapasitas_harian ?? null,
          ...(jam_buka && { jam_buka }),
        });
        samping.tersimpan.push(
          ...(jam_buka ? [`Buka: ${jam_buka}`] : []),
          minimal_hari_pesan === 0 ? "Bisa pesan untuk hari itu juga" : `Pesan minimal ${minimal_hari_pesan} hari sebelumnya`,
          kapasitas_harian ? `Paling banyak ${kapasitas_harian} pesanan per hari` : "Pesanan per hari tidak dibatasi",
        );
        return {
          toko: { minimal_hari_pesan, kapasitas_harian: kapasitas_harian ?? null },
          langkah_berikutnya: await langkahBerikutnya(),
        };
      },
    }),
    buatAlat({
      nama: "simpan_pembayaran",
      deskripsi:
        "Simpan kapan pembeli membayar. Untuk bayar di muka lewat transfer, sertakan rekening dan nama_penerima. Foto QRIS dipasang penjual lewat tombol di layar, bukan lewat alat ini.",
      skema: z.object({
        cara_bayar: z.enum(["di_muka", "saat_ambil"]),
        rekening: z.string().trim().min(1).max(120).optional().describe('Bank atau e-wallet dan nomornya, contoh "BCA 1234567890"'),
        nama_penerima: z.string().trim().min(1).max(80).optional().describe("Nama pemilik rekening"),
      }),
      jalankan: async ({ cara_bayar, rekening, nama_penerima }) => {
        const toko = await tokoPersiapan();
        const adaTujuan = Boolean(rekening || toko.rekening || toko.qris_url);
        if (cara_bayar === "di_muka" && !adaTujuan) {
          throw new GalatAlat(
            "masukan_tidak_valid",
            "Belum ada tujuan pembayaran. Minta penjual menekan tombol Pasang foto QRIS, atau menulis nomor rekening dan nama pemiliknya.",
          );
        }
        if (rekening && !nama_penerima && !toko.nama_penerima) {
          throw new GalatAlat("masukan_tidak_valid", "Tanyakan rekening itu atas nama siapa.");
        }
        if (rekening && !disebutPenjual(rekening, ucapanPenjual)) {
          throw new GalatAlat("masukan_tidak_valid", "Penjual belum menyebut nomor itu. Tanyakan nomornya.");
        }
        if (nama_penerima && !disebutPenjual(nama_penerima, ucapanPenjual)) {
          throw new GalatAlat("masukan_tidak_valid", "Penjual belum menyebut nama itu. Tanyakan rekeningnya atas nama siapa.");
        }
        await penyimpanan.ubahToko(tokoId, {
          cara_bayar,
          ...(rekening && { rekening }),
          ...(nama_penerima && { nama_penerima }),
        });
        samping.tersimpan.push(
          cara_bayar === "saat_ambil" ? "Pembeli bayar saat diambil" : "Pembeli bayar sebelum kue dibuat",
          ...(rekening ? [`Rekening: ${rekening} a.n. ${nama_penerima ?? toko.nama_penerima}`] : []),
        );
        return { cara_bayar, langkah_berikutnya: await langkahBerikutnya() };
      },
    }),
    buatAlat({
      nama: "simpan_pengantaran",
      deskripsi:
        "Simpan apakah pesanan bisa diantar, ongkirnya, dan sejauh mana. Hanya mendukung gratis atau satu ongkir untuk semua alamat.",
      skema: z.object({
        bisa_antar: z.boolean(),
        ongkir: z.number().int().min(0).max(1_000_000).optional().describe("Rupiah penuh, 0 = gratis. Wajib kalau bisa antar"),
        wilayah: z.string().trim().max(120).optional().describe('Batas antar sesuai jawaban penjual, contoh "Paling jauh 5 km"'),
      }),
      jalankan: async ({ bisa_antar, ongkir, wilayah = "" }) => {
        await tokoPersiapan();
        if (bisa_antar && ongkir === undefined) {
          throw new GalatAlat("masukan_tidak_valid", "Tanyakan dulu ongkirnya gratis atau berapa.");
        }
        if (ongkir && ongkir < HARGA_JANGGAL) {
          throw new GalatAlat("masukan_tidak_valid", `Tanyakan apakah maksudnya ${rupiah(ongkir * 1000)}.`);
        }
        await penyimpanan.ubahToko(tokoId, {
          ongkir: bisa_antar ? (ongkir ?? null) : null,
          wilayah_antar: bisa_antar ? wilayah : "",
        });
        samping.tersimpan.push(
          bisa_antar
            ? [ongkir ? `Bisa diantar, ongkir ${rupiah(ongkir)}` : "Bisa diantar, gratis", wilayah].filter(Boolean).join(", ")
            : "Pesanan diambil sendiri",
        );
        return { bisa_antar, langkah_berikutnya: await langkahBerikutnya() };
      },
    }),
    buatAlat({
      nama: "simpan_pengetahuan",
      deskripsi:
        "Simpan satu aturan atau info toko, misalnya pembatalan atau bahan. Topik yang sama akan diganti.",
      skema: z.object({
        topik: z.string().trim().min(1).max(60),
        isi: z.string().trim().min(1).max(500).describe("Kalimat lengkap sesuai jawaban penjual"),
      }),
      jalankan: async ({ topik, isi }) => {
        await tokoPersiapan();
        const lama = (await penyimpanan.daftarPengetahuan(tokoId)).find(
          (p) => p.topik.toLowerCase() === topik.toLowerCase(),
        );
        const pengetahuan = await penyimpanan.simpanPengetahuan(tokoId, lama?.topik ?? topik, isi);
        samping.tersimpan.push(`${pengetahuan.topik}: ${pengetahuan.isi}`);
        return {
          pengetahuan: { topik: pengetahuan.topik, isi: pengetahuan.isi },
          langkah_berikutnya: await langkahBerikutnya(),
        };
      },
    }),
    buatAlat({
      nama: "lewati_langkah",
      deskripsi: "Lewati langkah foto, bayar, aturan, atau coba kalau penjual memintanya.",
      skema: z.object({ langkah: z.enum(LANGKAH_BOLEH_DILEWATI) }),
      jalankan: async ({ langkah }) => {
        const toko = await tokoPersiapan();
        await penyimpanan.ubahToko(tokoId, { langkah_dilewati: [...new Set([...toko.langkah_dilewati, langkah])] });
        return { kemajuan: await ambilKemajuan(penyimpanan, tokoId) };
      },
    }),
    buatAlat({
      nama: "beri_pilihan",
      deskripsi:
        "Tampilkan tombol jawaban di bawah pesanmu. Panggil sebelum menulis pertanyaan yang jawabannya bisa dipilih.",
      skema: z.object({ pilihan: z.array(z.string().trim().min(1).max(40)).min(2).max(4) }),
      jalankan: async ({ pilihan }) => {
        samping.pilihan = pilihan.filter((p) => !TOMBOL_FOTO.test(p));
        return { ditampilkan: true };
      },
    }),
  ];

  return { alat, samping };
}
