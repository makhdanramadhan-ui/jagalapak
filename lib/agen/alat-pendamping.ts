import { z } from "zod";
import type { Kemajuan, Toko } from "@/lib/tipe";
import { normalisasiWarna } from "@/lib/warna";
import { temukanProduk } from "./cari-produk";
import { rupiah } from "@/lib/format";
import { ekstrakBatasBatalMenit } from "@/lib/pembeli";
import { skemaSatuan, tulisHarga } from "@/lib/satuan";
import { rapikanNama, slugDariNama } from "./format";
import { GalatAlat } from "./galat";
import { NAMA_HARI, tulisHariBuka } from "./hari-buka";
import { LANGKAH_BOLEH_DILEWATI, susunKemajuan } from "./kemajuan";
import { tulisWilayahDanTarif } from "./ongkir";
import type { Penyimpanan, PerubahanToko } from "./penyimpanan";
import { buatAlat, type Alat } from "./putaran";
import {
  bacaRekening,
  BATAS_REKENING,
  gabungRekening,
  metodeBelumLengkap,
  metodeBayar,
  nomorTertukar,
  tulisRekening,
  tulisSatuRekening,
} from "./rekening";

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

function satuanDisebut(satuan: string | undefined, namaKue: string, ucapan: string[]): string | undefined {
  if (!satuan) return undefined;
  const kataKue = namaKue.toLowerCase().split(/\s+/);
  const disebut = ucapan.some((u, i) => {
    const teks = u.toLowerCase();
    return teks.includes(satuan) && (i === ucapan.length - 1 || kataKue.some((kata) => teks.includes(kata)));
  });
  return disebut ? satuan : undefined;
}

const SLANG_ONGKIR: Record<number, RegExp> = {
  5000: /\bgoceng\b/i,
  10000: /\bceban\b/i,
  50000: /\b(gocap|goban)\b/i,
  100000: /\bcepek\b/i,
};

function ongkirDisebut(ongkir: number, ucapan: string[]): boolean {
  const gabungan = ucapan.join(" ").toLowerCase();
  if (ongkir === 0) {
    return /\b(gratis|free|nol|0)\b|(tanpa|tidak ada|gak ada|ga ada|nggak ada)\s+ongkir/i.test(gabungan);
  }
  const slang = SLANG_ONGKIR[ongkir];
  if (slang?.test(gabungan)) return true;
  const penuh = String(ongkir);
  if (ucapan.some((u) => u.replace(/\D/g, "").includes(penuh))) return true;
  if (ongkir % 1000 === 0) {
    const ribuan = ongkir / 1000;
    const polaRibuan = new RegExp(`\\b${ribuan}(?:[.,]0+)?\\s*(?:rb|ribu|k)\\b`, "i");
    if (polaRibuan.test(gabungan)) return true;
  }
  return false;
}

function wilayahDisebut(ucapan: string[]): boolean {
  const gabungan = ucapan.join(" ").toLowerCase();
  return /\b(\d+\s*(?:km|kilometer|m|meter)|radius|jarak|sekitar|kecamatan|kelurahan|kota|wilayah|area|bebas|semua alamat|tanpa batas|tidak ada batas|ga ada batas|gak ada batas|nggak ada batas|paling jauh|maksimal|maks)\b/i.test(
    gabungan,
  );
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
        deskripsi: z
          .string()
          .trim()
          .max(500)
          .optional()
          .describe(
            'WAJIB diisi jika penjual menyebut detail produk seperti isi per kotak/toples ("Isi 5 pcs per kotak"), bentuk & ukuran loyang ("Loyang bulat diameter 20 cm" atau "Loyang kotak 20x20 cm"), berat, atau varian rasa.',
          ),
        alamat: z.string().trim().max(300).optional(),
        jam_buka: z.string().trim().max(120).optional(),
        gaya_bahasa: z.enum(["santai", "sopan"]).optional().describe("Cara asisten bicara ke pembeli"),
        warna: z
          .string()
          .trim()
          .min(1)
          .max(20)
          .optional()
          .describe("Warna toko bebas: preset (cokelat, merah, hijau, biru, pink, krem, ungu) atau kode hex #rrggbb seperti #7c3aed"),
      }),
      jalankan: async (masukan) => {
        await tokoPersiapan();
        const perubahan: PerubahanToko = { ...masukan };
        if (masukan.warna) {
          const warna = normalisasiWarna(masukan.warna);
          if (!warna) {
            throw new GalatAlat(
              "masukan_tidak_valid",
              "Gunakan kode hex 6 digit seperti #7c3aed atau nama warna: cokelat, merah, hijau, biru, pink, krem, ungu.",
            );
          }
          perubahan.warna = warna;
        }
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
        satuan: skemaSatuan
          .optional()
          .describe("Harga berlaku untuk satu apa, contoh loyang, kotak, toples, buah, potong"),
        cara_jual: z.enum(["siap", "preorder"]).describe("siap = sudah jadi, preorder = dibuat setelah dipesan"),
        stok: z.number().int().min(0).max(100_000).optional().describe("Hanya untuk kue siap"),
        deskripsi: z
          .string()
          .trim()
          .max(500)
          .optional()
          .describe(
            'WAJIB diisi jika penjual menyebut detail produk seperti isi per kotak/toples ("Isi 5 pcs per kotak"), bentuk & ukuran loyang ("Loyang bulat diameter 20 cm" atau "Loyang kotak 20x20 cm"), berat, atau varian rasa.',
          ),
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
          satuan: satuanDisebut(masukan.satuan, masukan.nama, ucapanPenjual) ?? lama?.satuan ?? "",
          cara_jual: masukan.cara_jual,
          stok: masukan.stok ?? lama?.stok ?? 0,
          deskripsi: masukan.deskripsi ?? lama?.deskripsi ?? "",
          detail_wajib: masukan.detail_wajib ?? lama?.detail_wajib ?? [],
        });
        samping.tersimpan.push(
          `${tersimpan.nama}, ${tulisHarga(tersimpan)}${tersimpan.deskripsi ? ` (${tersimpan.deskripsi})` : ""}`,
        );
        const { id, nama, harga, satuan, cara_jual, stok, deskripsi, detail_wajib } = tersimpan;
        const kurang = !satuan
          ? `Penjual belum menyebut ${nama} dijual per apa. Tanyakan sekarang.`
          : !deskripsi && /^(kotak|toples|dus|box|paket|pack)$/i.test(satuan)
            ? `Penjual belum menyebut isi per ${satuan} untuk ${nama} (berapa pcs/potong atau beratnya). Tanyakan sekarang lalu simpan ke deskripsi.`
            : !deskripsi && /^loyang$/i.test(satuan)
              ? `Penjual belum menyebut bentuk dan ukuran loyang untuk ${nama} (bulat diameter berapa cm, atau kotak panjang x lebar berapa cm). Tanyakan sekarang lalu simpan ke deskripsi.`
              : undefined;
        return {
          produk: { id, nama, harga, satuan, cara_jual, stok, deskripsi, detail_wajib },
          ...(kurang && { kurang }),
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
        "Simpan kapan pembeli membayar dan rekening atau e-wallet tujuannya. Metode baru ditambahkan ke yang sudah ada, metode yang sama diganti. Foto QRIS dipasang penjual lewat tombol di layar, bukan lewat alat ini.",
      skema: z.object({
        cara_bayar: z.enum(["di_muka", "saat_ambil"]),
        rekening: z
          .array(
            z.object({
              metode: z.string().trim().min(1).max(40).describe('Nama bank atau e-wallet, contoh "BCA" atau "GoPay"'),
              nomor: z.string().trim().regex(/^\d[\d\s.-]*$/, "Nomor hanya berisi angka").max(40),
              atas_nama: z.string().trim().min(1).max(80).describe("Nama pemilik nomor itu, sesuai ucapan penjual"),
            }),
          )
          .max(BATAS_REKENING)
          .default([])
          .describe("Satu isian untuk tiap bank atau e-wallet. Jangan memasukkan QRIS"),
      }),
      jalankan: async ({ cara_bayar, rekening }) => {
        const toko = await tokoPersiapan();
        for (const { metode, nomor, atas_nama } of rekening) {
          if (!disebutPenjual(nomor, ucapanPenjual)) {
            throw new GalatAlat("masukan_tidak_valid", `Penjual belum menyebut nomor ${metode} itu. Tanyakan nomornya.`);
          }
          if (!disebutPenjual(atas_nama, ucapanPenjual)) {
            throw new GalatAlat("masukan_tidak_valid", `Penjual belum menyebut nama itu. Tanyakan ${metode} atas nama siapa.`);
          }
        }
        const baru = rekening.map((r) => ({ ...r, atas_nama: rapikanNama(r.atas_nama) }));
        const semua = gabungRekening(bacaRekening(toko), baru);
        for (const r of baru) {
          const pemilik = nomorTertukar(r, semua, ucapanPenjual);
          if (pemilik) {
            throw new GalatAlat("masukan_tidak_valid", `${r.nomor} disebut penjual untuk ${pemilik}, bukan ${r.metode}. Simpan ${pemilik} saja dan tanyakan nomor ${r.metode}.`);
          }
        }
        if (cara_bayar === "di_muka" && semua.length === 0 && !toko.qris_url) {
          throw new GalatAlat(
            "masukan_tidak_valid",
            "Belum ada tujuan pembayaran. Minta penjual menekan tombol Pasang foto QRIS, atau menulis nomor rekening dan nama pemiliknya.",
          );
        }
        const tersimpan = await penyimpanan.ubahToko(tokoId, {
          cara_bayar,
          ...(baru.length > 0 && { rekening: tulisRekening(semua) }),
        });
        samping.tersimpan.push(
          ...(cara_bayar === toko.cara_bayar
            ? []
            : [cara_bayar === "saat_ambil" ? "Pembeli bayar saat diambil" : "Pembeli bayar sebelum kue dibuat"]),
          ...baru.map(tulisSatuRekening).filter((baris) => !toko.rekening.split("\n").includes(baris)),
        );
        const belumLengkap = cara_bayar === "di_muka" ? metodeBelumLengkap(ucapanPenjual, tersimpan) : [];
        return {
          tersimpan: metodeBayar(tersimpan),
          ...(belumLengkap.length > 0
            ? { belum_lengkap: belumLengkap, tanyakan_sekarang: belumLengkap[0] }
            : cara_bayar === "di_muka"
              ? { tanyakan_sekarang: "Ada cara bayar lain?" }
              : { langkah_berikutnya: await langkahBerikutnya() }),
        };
      },
    }),
    buatAlat({
      nama: "simpan_pengantaran",
      deskripsi:
        "Simpan aturan pengantaran secara fleksibel: gratis, satu tarif tetap (isi ongkir), tarif bertingkat per radius/zona (isi tarif), atau tarif per jarak/meter/km (isi aturan_tarif). Hanya panggil setelah penjual menyebut sendiri tarif/gratis DAN batas radius/wilayah antar.",
      skema: z.object({
        bisa_antar: z.boolean(),
        ongkir: z
          .number()
          .int()
          .min(0)
          .max(1_000_000)
          .optional()
          .describe("Rupiah penuh (0 = gratis) untuk tarif tetap. Kosongkan jika memakai tarif bertingkat atau aturan_tarif"),
        tarif: z
          .array(
            z.object({
              label: z.string().trim().min(1).max(30).describe('Contoh "<=1 km", ">1-2 km"'),
              harga: z.number().int().min(0).max(1_000_000).describe("Rupiah penuh, 0 = gratis"),
            }),
          )
          .min(2)
          .max(6)
          .optional()
          .describe("Isi jika ongkir bertingkat berdasarkan radius/zona"),
        aturan_tarif: z
          .string()
          .trim()
          .min(1)
          .max(80)
          .optional()
          .describe('Isi jika ongkir fleksibel per jarak/satuan, contoh "Rp1.000 per 100 m" atau "Rp5.000 per km"'),
        wilayah: z
          .string()
          .trim()
          .max(120)
          .optional()
          .describe('Batas maksimal radius/wilayah antar, contoh "Maksimal radius 2 km dari toko" atau "Tanpa batas jarak"'),
      }),
      jalankan: async ({ bisa_antar, ongkir, tarif, aturan_tarif, wilayah = "" }) => {
        await tokoPersiapan();
        const adaTarif = (tarif && tarif.length >= 2) || Boolean(aturan_tarif);
        if (bisa_antar && ongkir === undefined && !adaTarif) {
          throw new GalatAlat(
            "masukan_tidak_valid",
            "Tanyakan dulu apakah ada ongkir atau gratis, sistem ongkirnya (sama semua, bertingkat per radius, atau per meter/km), dan berapa nominalnya.",
          );
        }
        if (ongkir && ongkir < HARGA_JANGGAL) {
          throw new GalatAlat("masukan_tidak_valid", `Tanyakan apakah maksudnya ${rupiah(ongkir * 1000)}.`);
        }
        if (bisa_antar && !adaTarif && ongkir !== undefined && !ongkirDisebut(ongkir, ucapanPenjual)) {
          throw new GalatAlat(
            "masukan_tidak_valid",
            "Penjual belum menyebut besaran ongkir atau gratis. Jangan mengarang angka ongkir; tanyakan dulu apakah ada ongkir atau gratis dan berapa nominalnya.",
          );
        }
        if (bisa_antar && tarif) {
          for (const t of tarif) {
            if (t.harga > 0 && t.harga < HARGA_JANGGAL) {
              throw new GalatAlat("masukan_tidak_valid", `Tanyakan apakah maksudnya ${rupiah(t.harga * 1000)} untuk ${t.label}.`);
            }
            if (!ongkirDisebut(t.harga, ucapanPenjual)) {
              throw new GalatAlat("masukan_tidak_valid", `Penjual belum menyebut ongkir ${rupiah(t.harga)} untuk ${t.label}.`);
            }
          }
        }
        if (bisa_antar && (!wilayah || !wilayahDisebut(ucapanPenjual))) {
          throw new GalatAlat(
            "masukan_tidak_valid",
            "Penjual belum menyebut batas maksimal radius atau jangkauan pengantaran. Tanyakan dulu apakah ada batas maksimal radius dari toko (berapa km/meter atau area mana saja).",
          );
        }
        const ongkirDasar = !bisa_antar
          ? null
          : tarif
            ? Math.min(...tarif.map((t) => t.harga))
            : aturan_tarif
              ? 0
              : (ongkir ?? 0);
        const wilayahLengkap = bisa_antar ? tulisWilayahDanTarif(wilayah, { tarif, aturanTarif: aturan_tarif }) : "";
        await penyimpanan.ubahToko(tokoId, {
          ongkir: ongkirDasar,
          wilayah_antar: wilayahLengkap,
        });
        const ringkasTarif = tarif
          ? tarif.map((t) => `${t.label} ${t.harga === 0 ? "gratis" : rupiah(t.harga)}`).join(", ")
          : aturan_tarif
            ? aturan_tarif
            : ongkirDasar
              ? `ongkir ${rupiah(ongkirDasar)}`
              : "gratis";
        samping.tersimpan.push(
          bisa_antar ? [`Bisa diantar`, ringkasTarif, wilayah].filter(Boolean).join(", ") : "Pesanan diambil sendiri",
        );
        return { bisa_antar, wilayah_antar: wilayahLengkap, langkah_berikutnya: await langkahBerikutnya() };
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
        if (/batal|cancel/i.test(`${topik} ${isi}`)) {
          const menit = ekstrakBatasBatalMenit(isi);
          if (menit !== null) {
            await penyimpanan.ubahToko(tokoId, { batas_batal_menit: menit }).catch(() => {});
          }
        }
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
