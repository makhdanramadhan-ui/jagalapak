import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { tulisJam, rupiah } from "@/lib/format";
import type { CaraTerima, Pelanggan, Produk, Toko } from "@/lib/tipe";
import { temukanProduk } from "./cari-produk";
import { GalatAlat, type KodeGalat } from "./galat";
import { NAMA_HARI, wajibHariCocok } from "./hari-buka";
import { jamSah, rentangJam } from "./jam";
import { bacaAturanTarif, bacaTarifOngkir } from "./ongkir";
import type { ItemBaru, Penyimpanan, PesananBerisi, WaktuDanCaraTerima } from "./penyimpanan";
import { buatAlat, type Alat } from "./putaran";
import { perluDibayar, tulisTagihan } from "./tagihan";
import {
  alasanTanggalDitolak,
  batasCari,
  namaTanggal,
  tanggalSah,
  tanggalTerdekat,
  type AlasanTanggal,
} from "./tanggal";

const BATAS_JUMLAH = 1000;
const RIWAYAT_PESANAN = 5;

const jumlah = z.number().int().min(1).max(BATAS_JUMLAH);
const tanggal = z.string().refine(tanggalSah, "Tanggal harus YYYY-MM-DD").describe("Format YYYY-MM-DD");

const hari = z.enum(NAMA_HARI).describe("Nama hari dari tanggal itu, lihat KALENDER");

const GALAT_TANGGAL: Record<AlasanTanggal, { code: KodeGalat; pesan: string }> = {
  terlalu_dekat: { code: "tanggal_terlalu_dekat", pesan: "terlalu dekat atau sudah lewat" },
  tutup: { code: "tanggal_tutup", pesan: "toko tutup" },
  penuh: { code: "tanggal_penuh", pesan: "pesanan di tanggal itu sudah penuh" },
};

export type KonteksToko = {
  penyimpanan: Penyimpanan;
  toko: Toko;
  pelanggan: Pelanggan;
  hariIni: string;
  jamSekarang: string;
  kunciPesan?: string;
};

export type HasilSampingToko = { pesananId?: string; diteruskan: boolean; diajukan: boolean; tagihan?: string };

function ringkasProduk(produk: Produk) {
  const { id, nama, deskripsi, harga, satuan, cara_jual, stok, detail_wajib } = produk;
  return { id, nama, deskripsi, harga, satuan, cara_jual, stok: cara_jual === "siap" ? stok : null, detail_wajib };
}

function cocokkanProduk(produk: Produk[], kataKunci: string): Produk[] {
  const kata = kataKunci.toLowerCase().split(/\s+/).filter((k) => k.length > 2);
  const cocok = produk.filter((p) => {
    const teks = `${p.nama} ${p.deskripsi}`.toLowerCase();
    return kata.some((k) => teks.includes(k));
  });
  return cocok.length > 0 ? cocok : produk;
}

function ambilProduk(produk: Produk[], id: string): Produk {
  const ketemu = temukanProduk(produk, id);
  if (!ketemu) throw new GalatAlat("tidak_ditemukan", `Produk ${id} tidak ada di toko ini. Pakai id dari DAFTAR KUE.`);
  return ketemu;
}

function periksaStok(item: { produk_id: string; nama_produk: string; cara_jual: string; jumlah: number }[], produk: Produk[]) {
  const diminta = new Map<string, number>();
  for (const i of item) {
    if (i.cara_jual === "siap") diminta.set(i.produk_id, (diminta.get(i.produk_id) ?? 0) + i.jumlah);
  }
  for (const [id, total] of diminta) {
    const { nama, stok } = ambilProduk(produk, id);
    if (stok < total) {
      const sisa = stok === 0 ? `${nama} sedang habis atau sudah dipesan orang lain.` : `Stok ${nama} tinggal ${stok}, diminta ${total}.`;
      throw new GalatAlat("stok_kurang", sisa);
    }
  }
}

function susunItem(
  masukan: { produk_id: string; jumlah: number; detail: { nama: string; isi: string }[] },
  produk: Produk[],
): ItemBaru {
  const p = ambilProduk(produk, masukan.produk_id);
  const namaDetail = masukan.detail.map((d) => d.nama.trim().toLowerCase());
  if (new Set(namaDetail).size !== namaDetail.length) {
    throw new GalatAlat("masukan_tidak_valid", `Detail ${p.nama} ada yang ganda. Cukup satu isian untuk tiap detail.`);
  }
  const detail = Object.fromEntries(
    masukan.detail.map((d) => {
      const wajib = p.detail_wajib.find((w) => w.toLowerCase() === d.nama.trim().toLowerCase());
      return [wajib ?? d.nama.trim(), d.isi.trim()];
    }),
  );
  const kurang = p.detail_wajib.filter((nama) => !detail[nama]);
  if (kurang.length > 0) {
    throw new GalatAlat("masukan_tidak_valid", `Tanyakan dulu ke pelanggan untuk ${p.nama}: ${kurang.join(", ")}.`);
  }
  return {
    produk_id: p.id,
    nama_produk: p.nama,
    harga_satuan: p.harga,
    cara_jual: p.cara_jual,
    jumlah: masukan.jumlah,
    detail,
  };
}

export function hitungTotal(item: Pick<ItemBaru, "harga_satuan" | "jumlah">[]): number {
  return item.reduce((total, i) => total + i.harga_satuan * i.jumlah, 0);
}

function susunTerima(
  toko: Toko,
  { cara_terima, alamat_antar, ongkir_pilihan }: { cara_terima: CaraTerima; alamat_antar?: string; ongkir_pilihan?: number },
): Pick<WaktuDanCaraTerima, "cara_terima" | "alamat_antar" | "ongkir"> {
  if (cara_terima === "ambil") return { cara_terima, alamat_antar: null, ongkir: 0 };
  if (toko.ongkir === null) {
    throw new GalatAlat("masukan_tidak_valid", "Toko ini tidak mengantar. Tawarkan ambil sendiri di toko.");
  }
  if (!alamat_antar) throw new GalatAlat("masukan_tidak_valid", "Tanyakan dulu alamat lengkap untuk diantar.");
  const daftarTarif = bacaTarifOngkir(toko.wilayah_antar);
  if (daftarTarif.length >= 2) {
    if (ongkir_pilihan === undefined || !daftarTarif.some((t) => t.harga === ongkir_pilihan)) {
      const opsi = daftarTarif.map((t) => `${t.label} (${rupiah(t.harga)})`).join(", ");
      throw new GalatAlat("masukan_tidak_valid", `Pilih ongkir_pilihan sesuai zona/radius toko: ${opsi}.`);
    }
    return { cara_terima, alamat_antar, ongkir: ongkir_pilihan };
  }
  if (bacaAturanTarif(toko.wilayah_antar) && ongkir_pilihan !== undefined) {
    return { cara_terima, alamat_antar, ongkir: ongkir_pilihan };
  }
  return { cara_terima, alamat_antar, ongkir: toko.ongkir };
}

type KonteksDraf = Pick<KonteksToko, "penyimpanan" | "toko" | "pelanggan" | "hariIni" | "jamSekarang">;

export type MasukanDraf = {
  item: { produk_id: string; jumlah: number; detail: { nama: string; isi: string }[] }[];
  tanggal_ambil: string;
  hari_ambil: string;
  jam_ambil: string;
  cara_terima: CaraTerima;
  alamat_antar?: string;
  catatan?: string;
};

async function periksaTanggal(konteks: KonteksDraf, diminta: string, adaPreorder: boolean) {
  const { penyimpanan, toko, hariIni } = konteks;
  const mulai = diminta < hariIni ? hariIni : diminta;
  const jadwal = await penyimpanan.jadwal(toko.id, hariIni, batasCari(mulai));
  const aturan = { toko, adaPreorder, hariIni, jadwal };
  return { alasan: alasanTanggalDitolak(diminta, aturan), terdekat: tanggalTerdekat(diminta, aturan) };
}

async function wajibTanggalBisa(konteks: KonteksDraf, diminta: string, adaPreorder: boolean) {
  const { alasan, terdekat } = await periksaTanggal(konteks, diminta, adaPreorder);
  if (!alasan) return;
  const { code, pesan } = GALAT_TANGGAL[alasan];
  const saran = terdekat ? ` Tanggal terdekat yang bisa: ${namaTanggal(terdekat)} (${terdekat}).` : "";
  throw new GalatAlat(code, `${namaTanggal(diminta)} tidak bisa: ${pesan}.${saran}`);
}

function wajibJamBisa(konteks: KonteksDraf, diminta: string, jam: string) {
  const { toko, hariIni, jamSekarang } = konteks;
  const buka = rentangJam(toko.jam_buka);
  if (buka && (jam < buka.buka || jam > buka.tutup)) {
    const rentang = `${tulisJam(buka.buka)} sampai ${tulisJam(buka.tutup)}`;
    throw new GalatAlat("jam_tidak_bisa", `${tulisJam(jam)} di luar jam buka. Bisa ${rentang}.`);
  }
  if (diminta === hariIni && jam <= jamSekarang) {
    throw new GalatAlat("jam_tidak_bisa", `${tulisJam(jam)} hari ini sudah lewat. Pilih jam lain.`);
  }
}

export async function siapkanDraf(konteks: KonteksDraf, masukan: MasukanDraf) {
  const { penyimpanan, toko, pelanggan, hariIni, jamSekarang } = konteks;
  wajibHariCocok(masukan.tanggal_ambil, masukan.hari_ambil);
  const produk = await penyimpanan.produkAktif(toko.id);
  const item = masukan.item.map((i) => susunItem(i, produk));
  periksaStok(item, produk);
  await wajibTanggalBisa(konteks, masukan.tanggal_ambil, item.some((i) => i.cara_jual === "preorder"));
  wajibJamBisa(konteks, masukan.tanggal_ambil, masukan.jam_ambil);
  const terima = {
    tanggal_ambil: masukan.tanggal_ambil,
    jam_ambil: masukan.jam_ambil,
    ...susunTerima(toko, masukan),
  };
  const lama = (await penyimpanan.pesananPelanggan(pelanggan.id, RIWAYAT_PESANAN)).find((p) => p.status === "draf");
  const tidakBerubah = lama !== undefined && sidikIsi(lama) === sidikIsi({ ...terima, item });
  const draf = {
    toko_id: toko.id,
    pelanggan_id: pelanggan.id,
    ...terima,
    catatan: masukan.catatan?.trim() || lama?.catatan || null,
    total: hitungTotal(item) + terima.ongkir,
    item,
  };
  return { draf, tidakBerubah, versiLama: lama?.versi ?? null };
}

type IsiPesanan = WaktuDanCaraTerima & { item: ItemBaru[] };

function sidikIsi({ tanggal_ambil, jam_ambil, cara_terima, alamat_antar, ongkir, item }: IsiPesanan): string {
  const baris = item.map((i) => {
    const detail = Object.entries(i.detail).map(([nama, isi]) => `${nama}=${isi}`);
    return [i.produk_id, i.jumlah, i.harga_satuan, ...detail.sort()].join("|");
  });
  const terima = [tanggal_ambil, jam_ambil?.slice(0, 5), cara_terima, alamat_antar, ongkir].join("|");
  return [terima, ...baris.sort()].join("\n").toLowerCase();
}

export function buatAlatToko(konteks: KonteksToko): { alat: Alat[]; samping: HasilSampingToko } {
  const { penyimpanan, toko, pelanggan, hariIni, jamSekarang, kunciPesan } = konteks;
  const samping: HasilSampingToko = { diteruskan: false, diajukan: false };
  let drafBelumDibaca: string | null = null;
  const revisiBaru = new Set<string>();
  const kunciOperasi = (nama: string, masukan: unknown) =>
    kunciPesan
      ? createHash("sha256").update(`${kunciPesan}|${nama}|${JSON.stringify(masukan)}`).digest("hex")
      : randomUUID();

  async function ambilPesanan(id: string): Promise<PesananBerisi> {
    const pesanan = (await penyimpanan.pesananPelanggan(pelanggan.id, RIWAYAT_PESANAN)).find(
      (p) => p.id === id || p.kode === id,
    );
    if (!pesanan) throw new GalatAlat("tidak_ditemukan", "Pesanan itu bukan milik pelanggan ini.");
    return pesanan;
  }

  const alat = [
    buatAlat({
      nama: "cari_produk",
      deskripsi:
        "Cari kue di toko ini beserta harga, stok, dan detail yang wajib ditanyakan. Kalau tidak ada yang cocok, semua kue toko dikembalikan.",
      skema: z.object({ kata_kunci: z.string().describe("Nama atau jenis kue. Kosongkan untuk melihat semua.") }),
      jalankan: async ({ kata_kunci }) => {
        const produk = await penyimpanan.produkAktif(toko.id);
        return { produk: cocokkanProduk(produk, kata_kunci).map(ringkasProduk) };
      },
    }),
    buatAlat({
      nama: "cek_stok",
      deskripsi: "Periksa apakah stok kue siap cukup. Kue preorder selalu cukup karena dibuat setelah dipesan.",
      skema: z.object({ produk_id: z.string(), jumlah }),
      jalankan: async (masukan) => {
        const p = ambilProduk(await penyimpanan.produkAktif(toko.id), masukan.produk_id);
        return p.cara_jual === "siap"
          ? { cukup: p.stok >= masukan.jumlah, stok: p.stok }
          : { cukup: true, stok: null };
      },
    }),
    buatAlat({
      nama: "cek_tanggal",
      deskripsi: "Periksa apakah kue bisa diambil di tanggal tertentu. Kalau tidak bisa, tanggal terdekat dikembalikan.",
      skema: z.object({ tanggal, hari, produk_id: z.array(z.string()).min(1).describe("Semua kue yang akan dipesan") }),
      jalankan: async (masukan) => {
        wajibHariCocok(masukan.tanggal, masukan.hari);
        const produk = await penyimpanan.produkAktif(toko.id);
        const adaPreorder = masukan.produk_id.some((id) => ambilProduk(produk, id).cara_jual === "preorder");
        const { alasan, terdekat } = await periksaTanggal(konteks, masukan.tanggal, adaPreorder);
        return { bisa: alasan === null, alasan, tanggal_terdekat: terdekat };
      },
    }),
    buatAlat({
      nama: "simpan_draf",
      deskripsi:
        "Simpan draf pesanan setelah kue, jumlah, detail wajib, tanggal, jam, dan cara terima lengkap. Menyimpan lagi berarti mengganti seluruh isi draf. Total dihitung server.",
      skema: z.object({
        item: z
          .array(
            z.object({
              produk_id: z.string(),
              jumlah,
              detail: z
                .array(z.object({ nama: z.string().min(1), isi: z.string().min(1) }))
                .default([])
                .describe("Jawaban pelanggan untuk setiap detail_wajib"),
            }),
          )
          .min(1),
        tanggal_ambil: tanggal,
        hari_ambil: hari,
        jam_ambil: z
          .string()
          .refine(jamSah, "Jam harus HH:MM")
          .describe("Jam yang disebut pelanggan, format 24 jam HH:MM. Jam 1 siang = 13:00"),
        cara_terima: z.enum(["ambil", "antar"]).describe("ambil = diambil di toko, antar = diantar. Sesuai jawaban pelanggan"),
        alamat_antar: z.string().trim().max(300).optional().describe("Alamat lengkap dari pelanggan, hanya untuk antar"),
        ongkir_pilihan: z
          .number()
          .int()
          .min(0)
          .max(1_000_000)
          .optional()
          .describe("Nominal ongkir dalam rupiah penuh jika toko punya tarif bertingkat/per jarak"),
        catatan: z.string().optional().describe("Hanya permintaan khusus yang ditulis pelanggan"),
      }),
      jalankan: async (masukan) => {
        const { draf, tidakBerubah } = await siapkanDraf(konteks, masukan);
        const pesanan = await penyimpanan.simpanDraf(draf, kunciOperasi("simpan_draf", draf));
        samping.pesananId = pesanan.id;
        if (!tidakBerubah) drafBelumDibaca = pesanan.id;
        return {
          pesanan_id: pesanan.id,
          kode: pesanan.kode,
          item: draf.item,
          total: pesanan.total,
          tanggal_ambil: namaTanggal(pesanan.tanggal_ambil),
          jam_ambil: tulisJam(masukan.jam_ambil),
          cara_terima: draf.cara_terima,
          alamat_antar: draf.alamat_antar,
          ongkir: draf.ongkir,
        };
      },
    }),
    buatAlat({
      nama: "ajukan_pesanan",
      deskripsi:
        "Kirim draf ke penjual untuk diputuskan. Hanya setelah pelanggan membaca rincian draf dan menyatakan setuju di pesan berikutnya.",
      skema: z.object({ pesanan_id: z.string() }),
      jalankan: async ({ pesanan_id }) => {
        const pesanan = await ambilPesanan(pesanan_id);
        if (pesanan.id === drafBelumDibaca) {
          throw new GalatAlat(
            "status_tidak_sesuai",
            "Pelanggan belum melihat draf ini. Tunjukkan rincian dan totalnya, lalu tunggu jawabannya.",
          );
        }
        const produk = await penyimpanan.produkAktif(toko.id);
        periksaStok(pesanan.item, produk);
        await wajibTanggalBisa(konteks, pesanan.tanggal_ambil, pesanan.item.some((i) => i.cara_jual === "preorder"));
        if (!pesanan.jam_ambil) {
          throw new GalatAlat("masukan_tidak_valid", "Jamnya belum ada. Tanyakan jamnya, lalu simpan draf lagi.");
        }
        wajibJamBisa(konteks, pesanan.tanggal_ambil, pesanan.jam_ambil.slice(0, 5));
        let diajukan;
        try {
          diajukan = await penyimpanan.ajukanPesanan(
            pesanan.id,
            pesanan.versi ?? 1,
            kunciOperasi("ajukan_pesanan", { pesanan_id: pesanan.id, versi: pesanan.versi ?? 1 }),
          );
        } catch (galat) {
          if (galat instanceof GalatAlat) throw galat;
          throw new GalatAlat("status_tidak_sesuai", "Pesanan ini sudah pernah diajukan atau dibatalkan.");
        }
        samping.pesananId = diajukan.id;
        samping.diajukan = true;
        return { status: diajukan.status, versi: diajukan.versi };
      },
    }),
    buatAlat({
      nama: "kirim_tagihan",
      deskripsi: "Tampilkan lagi semua cara bayar dan total pesanan yang belum dibayar, kalau pelanggan memintanya.",
      skema: z.object({ pesanan_id: z.string() }),
      jalankan: async ({ pesanan_id }) => {
        const pesanan = await ambilPesanan(pesanan_id);
        if (!perluDibayar(toko, pesanan)) {
          throw new GalatAlat("status_tidak_sesuai", "Pesanan ini tidak sedang menunggu pembayaran.");
        }
        samping.pesananId = pesanan.id;
        samping.tagihan = tulisTagihan(toko, {
          ...pesanan,
          kedaluwarsa_pada: pesanan.pembayaran?.kedaluwarsa_pada ?? null,
        });
        return { ditampilkan: true };
      },
    }),
    buatAlat({
      nama: "usul_revisi",
      deskripsi:
        "Usulkan perubahan isi pesanan yang masih menunggu keputusan penjual. Panggil hanya setelah pelanggan menyebut perubahan lengkap. Tampilkan rincian dan total baru dari hasil alat ini, lalu tunggu pelanggan menyatakan setuju sebelum memanggil jawab_revisi.",
      skema: z.object({
        kode: z.string().describe("Kode pesanan, contoh JL-0001"),
        versi: z.number().int().min(1).describe("Versi pesanan saat ini dari data pesanan"),
        rincian: z
          .array(
            z.object({
              produk_id: z.string(),
              jumlah,
              detail: z
                .array(z.object({ nama: z.string().min(1), isi: z.string().min(1) }))
                .default([]),
            }),
          )
          .min(1)
          .describe("Daftar lengkap produk pengganti, bukan hanya yang berubah"),
      }),
      jalankan: async ({ kode, versi, rincian }) => {
        const pesanan = await ambilPesanan(kode);
        if (pesanan.status !== "menunggu") {
          throw new GalatAlat("status_tidak_sesuai", "Perubahan isi hanya bisa diusulkan saat pesanan menunggu keputusan penjual.");
        }
        const produk = await penyimpanan.produkAktif(toko.id);
        const item = rincian.map((i) => susunItem(i, produk));
        periksaStok(item, produk);
        const hasil = await penyimpanan.usulRevisi(
          pelanggan.id,
          pesanan.id,
          versi,
          item.map((i) => ({ produk_id: i.produk_id, jumlah: i.jumlah, detail: i.detail })),
          kunciOperasi("usul_revisi", { pesanan_id: pesanan.id, versi, rincian }),
        );
        revisiBaru.add(hasil.revisi_id);
        samping.pesananId = pesanan.id;
        return {
          ...hasil,
          ketentuan:
            "Tampilkan rincian dan total baru. Jangan menerapkan sebelum pelanggan menyatakan setuju di pesan berikutnya.",
        };
      },
    }),
    buatAlat({
      nama: "jawab_revisi",
      deskripsi:
        "Terapkan atau buang usulan revisi sesuai jawaban pelanggan. terima = pelanggan menyatakan setuju setelah melihat rincian dan total baru; buang = pelanggan menolak atau membatalkan usulan.",
      skema: z.object({
        revisi_id: z.string().describe("revisi_id dari hasil usul_revisi"),
        versi: z.number().int().min(1).describe("versi dari hasil usul_revisi"),
        keputusan: z.enum(["terima", "buang"]),
      }),
      jalankan: async ({ revisi_id, versi, keputusan }) => {
        if (revisiBaru.has(revisi_id)) {
          throw new GalatAlat(
            "status_tidak_sesuai",
            "Pelanggan belum melihat usulan ini. Tampilkan rincian dan total barunya, lalu tunggu jawabannya.",
          );
        }
        try {
          return await penyimpanan.jawabRevisi(
            pelanggan.id,
            revisi_id,
            versi,
            keputusan,
            kunciOperasi("jawab_revisi", { revisi_id, versi, keputusan }),
          );
        } catch (galat) {
          if (galat instanceof GalatAlat) throw galat;
          throw new GalatAlat("status_tidak_sesuai", "Usulan revisi ini sudah diputuskan atau versinya sudah berubah.");
        }
      },
    }),
    buatAlat({
      nama: "batalkan_pesanan",
      deskripsi:
        "Batalkan pesanan hanya setelah pelanggan menyatakan konfirmasi pembatalan dengan jelas. Sebutkan kode dan versi pesanan saat ini. Pesanan yang sudah dibayar atau diproses akan diteruskan ke penjual, bukan langsung dibatalkan.",
      skema: z.object({
        kode: z.string().describe("Kode pesanan, contoh JL-0001"),
        versi: z.number().int().min(1).describe("Versi pesanan saat ini dari data pesanan"),
      }),
      jalankan: async ({ kode, versi }) => {
        const pesanan = await ambilPesanan(kode);
        const hasil = await penyimpanan.batalkanPesanan(
          pelanggan.id,
          pesanan.id,
          versi,
          kunciOperasi("batalkan_pesanan", { pesanan_id: pesanan.id, versi }),
        );
        samping.pesananId = pesanan.id;
        return {
          ...hasil,
          keterangan: hasil.kasus
            ? "Permintaan pembatalan sudah diteruskan ke penjual untuk diputuskan. Jangan janjikan pesanan sudah dibatalkan."
            : "Pesanan sudah dibatalkan.",
        };
      },
    }),
    buatAlat({
      nama: "teruskan_ke_pemilik",
      deskripsi:
        "Serahkan chat ke penjual kalau pelanggan minta kue dibuat khusus, jawabannya tidak ada di data toko, pelanggan minta bicara dengan orang, atau ada keluhan.",
      skema: z.object({ alasan: z.string() }),
      jalankan: async () => {
        await penyimpanan.tandaiPerluDibalas(pelanggan.id);
        samping.diteruskan = true;
        return { diteruskan: true };
      },
    }),
  ];

  return { alat, samping };
}
