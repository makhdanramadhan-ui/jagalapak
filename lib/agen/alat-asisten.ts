import { z } from "zod";
import { rupiah } from "@/lib/format";
import { skemaSatuan, tulisHarga } from "@/lib/satuan";
import type { StatusPesanan, Toko } from "@/lib/tipe";
import { normalisasiWarna } from "@/lib/warna";
import { temukanProduk } from "./cari-produk";
import { rapikanNama } from "./format";
import { GalatAlat } from "./galat";
import { NAMA_HARI, tulisHariBuka, wajibHariCocok } from "./hari-buka";
import type { Kantor, PesananToko } from "./kantor";
import type { HasilSampingPendamping } from "./alat-pendamping";
import { buatAlat, type Alat } from "./putaran";
import { namaTanggal, tanggalSah } from "./tanggal";

const HARGA_JANGGAL = 500;
const BATAS_TOMBOL = 4;

const harga = z.number().int().min(1).max(100_000_000).describe("Rupiah penuh, 50rb = 50000");
const satuan = skemaSatuan.describe("Harga berlaku untuk satu apa, contoh loyang, kotak, toples, buah, potong");
const stok = z.number().int().min(0).max(100_000).describe("Hanya untuk kue siap");
const caraJual = z.enum(["siap", "preorder"]).describe("siap = sudah jadi, preorder = dibuat setelah dipesan");
const detailWajib = z.array(z.string().trim().min(1).max(40)).max(6).describe("Yang harus ditanyakan ke pembeli");

type Keputusan = "terima" | "tolak" | "siap" | "selesai";

const PERINTAH: Record<Keputusan, { kata: RegExp; dari: StatusPesanan[]; tombol: string; hasil: string }> = {
  terima: {
    kata: /\b(terima|setujui|setuju|acc)\b/,
    dari: ["menunggu"],
    tombol: "Terima",
    hasil: "diterima, tagihan disiapkan untuk pembeli",
  },
  tolak: { kata: /\b(tolak|ditolak)\b/, dari: ["menunggu"], tombol: "Tolak", hasil: "ditolak, pembeli sudah dikabari" },
  siap: {
    kata: /\b(siap|siapkan|matang)\b/,
    dari: ["diproses"],
    tombol: "Siap",
    hasil: "siap diserahkan ke pembeli",
  },
  selesai: {
    kata: /\b(selesai|selesaikan|diambil|diantar|diserahkan)\b/,
    dari: ["siap_diambil", "siap_dikirim"],
    tombol: "Selesaikan",
    hasil: "selesai dan tercatat lunas",
  },
};
const PENYANGKAL = /\b(jangan|jgn|tidak|gak|ga|nggak|ngga|belum|bukan)\b/;
const BATAL_TOLAK = /\b(jangan|jgn|tidak|gak|ga|nggak|ngga|belum|bukan)\s+(\w+\s+)?(di)?tolak\b/;

export function diperintahkan(ucapan: string, keputusan: Keputusan, kode: string): boolean {
  const teks = ucapan.toLowerCase();
  const nomor = Number(kode.replace(/\D/g, ""));
  const menyebutKode = new RegExp(`\\bjl[- ]?0*${nomor}\\b|\\b0+${nomor}\\b`).test(teks);
  if (!menyebutKode || !PERINTAH[keputusan].kata.test(teks)) return false;
  return !(keputusan === "tolak" ? BATAL_TOLAK : PENYANGKAL).test(teks);
}

function wajibHargaWajar(nilai: number | undefined) {
  if (nilai !== undefined && nilai < HARGA_JANGGAL) {
    throw new GalatAlat("masukan_tidak_valid", `Tanyakan apakah maksudnya ${rupiah(nilai * 1000)}.`);
  }
}

export function buatAlatAsisten(kantor: Kantor, ucapan: string): { alat: Alat[]; samping: HasilSampingPendamping } {
  const samping: HasilSampingPendamping = { pilihan: [], tersimpan: [] };

  async function ambilProduk(id: string) {
    const produk = temukanProduk(await kantor.produk(), id);
    if (!produk) throw new GalatAlat("tidak_ditemukan", "Kue itu tidak ada di toko ini.");
    return produk;
  }

  async function ambilPesanan(kode: string): Promise<PesananToko> {
    const pesanan = (await kantor.pesanan()).find((p) => p.kode === kode.trim().toUpperCase());
    if (!pesanan) throw new GalatAlat("tidak_ditemukan", "Kode pesanan itu tidak ada di daftar PESANAN.");
    return pesanan;
  }

  const alat = [
    buatAlat({
      nama: "ubah_toko",
      deskripsi:
        "Ubah profil, tampilan, atau jadwal rutin toko. Isi hanya yang diminta owner. Untuk mengubah hari atau jam buka, isi hari_buka dan jam sekaligus; yang tidak berubah disalin dari DATA TOKO.",
      skema: z.object({
        nama: z.string().trim().min(1).max(80).optional(),
        deskripsi: z.string().trim().max(500).optional().describe("Cerita singkat di halaman toko"),
        alamat: z.string().trim().max(300).optional(),
        warna: z
          .string()
          .trim()
          .min(1)
          .max(20)
          .optional()
          .describe("Warna halaman toko: preset (cokelat, merah, hijau, biru, pink, krem, ungu) atau kode hex #rrggbb seperti #7c3aed"),
        gaya_bahasa: z.enum(["santai", "sopan"]).optional().describe("Cara AI bicara ke pembeli"),
        hari_buka: z.array(z.enum(NAMA_HARI)).min(1).optional().describe("Semua hari buka satu per satu"),
        jam: z.string().trim().max(60).optional().describe('Contoh "08.00-17.00"'),
        minimal_hari_pesan: z.number().int().min(0).max(60).optional().describe("Bisa hari itu juga = 0"),
        kapasitas_harian: z.number().int().min(1).max(1000).nullable().optional().describe("null = tidak dibatasi"),
        ongkir: z.number().int().min(0).max(1_000_000).nullable().optional().describe("Satu ongkir untuk semua alamat. 0 = gratis, null = berhenti mengantar"),
        wilayah_antar: z.string().trim().max(120).optional().describe('Contoh "Paling jauh 5 km"'),
      }),
      jalankan: async ({ hari_buka, jam, ...isi }) => {
        if (Boolean(hari_buka) !== Boolean(jam)) {
          throw new GalatAlat("masukan_tidak_valid", "Isi hari_buka dan jam sekaligus. Salin yang tidak berubah dari DATA TOKO.");
        }
        const warna = isi.warna ? normalisasiWarna(isi.warna) : undefined;
        if (isi.warna && !warna) {
          throw new GalatAlat(
            "masukan_tidak_valid",
            "Gunakan kode hex 6 digit seperti #7c3aed atau nama warna: cokelat, merah, hijau, biru, pink, krem, ungu.",
          );
        }
        const perubahan = {
          ...isi,
          ...(warna && { warna }),
          ...(hari_buka && { jam_buka: `${tulisHariBuka(hari_buka)}, ${jam}` }),
        };
        if (Object.keys(perubahan).length === 0) {
          throw new GalatAlat("masukan_tidak_valid", "Belum ada yang diubah. Tanyakan apa yang mau diganti.");
        }
        wajibHargaWajar(isi.ongkir || undefined);
        const toko = await kantor.ubahToko(perubahan);
        samping.tersimpan.push(...tulisPerubahan(perubahan, toko));
        return { berhasil: true };
      },
    }),
    buatAlat({
      nama: "tambah_kue",
      deskripsi: "Tambah satu kue baru ke katalog. Tanyakan harga, satuannya, dan cara jualnya kalau belum disebut.",
      skema: z.object({
        nama: z.string().trim().min(1).max(80),
        harga,
        satuan: satuan.min(1),
        cara_jual: caraJual,
        stok: stok.optional(),
        deskripsi: z.string().trim().max(500).default(""),
        detail_wajib: detailWajib.default([]),
      }),
      jalankan: async (masukan) => {
        wajibHargaWajar(masukan.harga);
        const kembar = (await kantor.produk()).find((p) => p.nama.toLowerCase() === masukan.nama.toLowerCase());
        if (kembar) throw new GalatAlat("masukan_tidak_valid", `Kue itu sudah ada, id ${kembar.id}. Pakai ubah_kue.`);
        if (masukan.cara_jual === "siap" && masukan.stok === undefined) {
          throw new GalatAlat("masukan_tidak_valid", "Tanyakan dulu stoknya ada berapa.");
        }
        const produk = await kantor.tambahProduk({ ...masukan, nama: rapikanNama(masukan.nama), stok: masukan.stok ?? 0 });
        samping.tersimpan.push(`Kue baru: ${produk.nama}, ${tulisHarga(produk)}`);
        return { id: produk.id, nama: produk.nama };
      },
    }),
    buatAlat({
      nama: "ubah_kue",
      deskripsi:
        "Ubah satu kue. Isi hanya yang diminta. Stok ditulis sebagai jumlah akhir, bukan selisih. Untuk berhenti menjual kue, isi dijual = false.",
      skema: z.object({
        produk_id: z.string(),
        nama: z.string().trim().min(1).max(80).optional(),
        harga: harga.optional(),
        satuan: satuan.optional(),
        stok: stok.optional(),
        cara_jual: caraJual.optional(),
        deskripsi: z.string().trim().max(500).optional(),
        detail_wajib: detailWajib.optional(),
        dijual: z.boolean().optional(),
      }),
      jalankan: async ({ produk_id, dijual, ...isi }) => {
        wajibHargaWajar(isi.harga);
        const lama = await ambilProduk(produk_id);
        const perubahan = { ...isi, ...(dijual !== undefined && { aktif: dijual }) };
        if (Object.keys(perubahan).length === 0) {
          throw new GalatAlat("masukan_tidak_valid", "Belum ada yang diubah. Tanyakan apa yang mau diganti.");
        }
        const baru = await kantor.ubahProduk(lama.id, perubahan);
        const rincian = [
          ...(isi.nama ? [`sekarang ${baru.nama}`] : []),
          ...(isi.harga ? [`${rupiah(lama.harga)} jadi ${rupiah(baru.harga)}`] : []),
          ...(isi.satuan ? [`dijual per ${baru.satuan}`] : []),
          ...(isi.stok !== undefined ? [`stok ${lama.stok} jadi ${baru.stok}`] : []),
          ...(isi.cara_jual ? [baru.cara_jual === "siap" ? "sudah jadi" : "dibuat setelah dipesan"] : []),
          ...(isi.deskripsi !== undefined ? ["deskripsi diganti"] : []),
          ...(isi.detail_wajib ? [`ditanyakan ke pembeli: ${baru.detail_wajib.join(", ") || "tidak ada"}`] : []),
          ...(dijual !== undefined ? [dijual ? "dijual lagi" : "tidak dijual"] : []),
        ];
        samping.tersimpan.push(`${lama.nama}: ${rincian.join(", ")}`);
        return { berhasil: true };
      },
    }),
    buatAlat({
      nama: "atur_libur",
      deskripsi: "Tutup atau buka lagi toko di satu tanggal tertentu. Untuk hari tutup rutin tiap minggu, pakai ubah_toko.",
      skema: z.object({
        tanggal: z.string().refine(tanggalSah, "Tanggal harus YYYY-MM-DD"),
        hari: z.enum(NAMA_HARI).describe("Nama hari dari tanggal itu, lihat KALENDER"),
        libur: z.boolean(),
      }),
      jalankan: async ({ tanggal, hari, libur }) => {
        wajibHariCocok(tanggal, hari);
        await (libur ? kantor.tutupTanggal(tanggal) : kantor.bukaTanggal(tanggal));
        samping.tersimpan.push(`${namaTanggal(tanggal)} ${libur ? "libur" : "buka"}`);
        const terdampak = (await kantor.pesanan()).filter(
          (p) =>
            libur &&
            p.tanggal_ambil === tanggal &&
            ["menunggu", "disetujui", "diproses", "siap_diambil", "siap_dikirim"].includes(p.status),
        );
        return {
          berhasil: true,
          pesanan_di_tanggal_itu: terdampak.map((p) => p.kode),
          pesanan_terdampak: terdampak.map((p) => ({
            id: p.id,
            kode: p.kode,
            status: p.status,
            tautan: `/dashboard/pesanan/${p.id}`,
          })),
        };
      },
    }),
    buatAlat({
      nama: "simpan_aturan",
      deskripsi: "Tambah atau ganti satu aturan toko yang dipakai AI untuk menjawab pembeli, misalnya DP atau pembatalan.",
      skema: z.object({ topik: z.string().trim().min(1).max(60), isi: z.string().trim().min(1).max(500) }),
      jalankan: async ({ topik, isi }) => {
        const aturan = await kantor.simpanAturan(topik, isi);
        samping.tersimpan.push(`Aturan ${aturan.topik}: ${aturan.isi}`);
        return { berhasil: true };
      },
    }),
    buatAlat({
      nama: "hapus_aturan",
      deskripsi: "Hapus satu aturan toko, hanya kalau owner memintanya.",
      skema: z.object({ topik: z.string().trim().min(1) }),
      jalankan: async ({ topik }) => {
        const aturan = (await kantor.aturan()).find((a) => a.topik.toLowerCase() === topik.toLowerCase());
        if (!aturan) throw new GalatAlat("tidak_ditemukan", "Aturan itu tidak ada.");
        await kantor.hapusAturan(aturan.id);
        samping.tersimpan.push(`Aturan ${aturan.topik} dihapus`);
        return { berhasil: true };
      },
    }),
    buatAlat({
      nama: "putuskan_pesanan",
      deskripsi:
        "Terima, tolak, tandai siap, atau selesaikan satu pesanan atas perintah owner. Server hanya menjalankannya kalau pesan terakhir owner menyebut kode dan perintahnya. Kalau belum, tombol konfirmasi muncul otomatis. Untuk uang yang tidak masuk padahal bukti sudah ada, jangan pakai alat ini; minta owner memeriksa bukti lewat halaman pesanan.",
      skema: z.object({
        kode: z.string().describe("Contoh JL-0042"),
        keputusan: z.enum(["terima", "tolak", "siap", "selesai"]).describe("terima/tolak saat menunggu; siap saat diproses; selesai saat sudah siap diambil atau dikirim"),
        alasan: z.string().trim().max(300).optional().describe("Wajib untuk tolak, dari owner. Dibaca pembeli"),
      }),
      jalankan: async ({ kode, keputusan, alasan }) => {
        const pesanan = await ambilPesanan(kode);
        const { dari, tombol, hasil } = PERINTAH[keputusan];
        if (!dari.includes(pesanan.status)) {
          throw new GalatAlat("status_tidak_sesuai", `Pesanan ${pesanan.kode} sekarang ${pesanan.status}.`);
        }
        if (keputusan === "tolak" && !alasan) {
          throw new GalatAlat("masukan_tidak_valid", "Tanyakan alasannya, karena akan dibaca pembeli.");
        }
        if (!diperintahkan(ucapan, keputusan, pesanan.kode)) {
          const konfirmasi = `${tombol} ${pesanan.kode}${alasan ? `: ${alasan}` : ""}`.slice(0, 80);
          samping.pilihan = [...new Set([...samping.pilihan, konfirmasi])].slice(0, BATAS_TOMBOL);
          return { menunggu_konfirmasi: true, petunjuk: "Tombol konfirmasi sudah tampil. Sebutkan isi pesanannya dan minta owner menekan tombol itu." };
        }
        const versi = pesanan.versi ?? 1;
        if (keputusan === "terima") await kantor.terima(pesanan.id, versi);
        else if (keputusan === "siap") await kantor.siapkan(pesanan.id, versi);
        else if (keputusan === "selesai") await kantor.selesaikan(pesanan.id, versi);
        else await kantor.tolak(pesanan.id, versi, alasan ?? "");
        samping.tersimpan.push(`${pesanan.kode} ${hasil}`);
        return { berhasil: true };
      },
    }),
    buatAlat({
      nama: "beri_pilihan",
      deskripsi: "Tampilkan tombol jawaban kalau jawabannya bisa ditebak.",
      skema: z.object({ pilihan: z.array(z.string().trim().min(1).max(40)).min(2).max(BATAS_TOMBOL) }),
      jalankan: async ({ pilihan }) => {
        if (samping.pilihan.length === 0) samping.pilihan = pilihan;
        return { ditampilkan: true };
      },
    }),
  ];

  return { alat, samping };
}

function tulisPerubahan(isi: Partial<Toko>, toko: Toko): string[] {
  return [
    ...(isi.nama ? [`Nama toko: ${toko.nama}`] : []),
    ...(isi.deskripsi !== undefined ? ["Cerita toko diganti"] : []),
    ...(isi.alamat !== undefined ? [`Alamat: ${toko.alamat || "dikosongkan"}`] : []),
    ...(isi.warna ? [`Warna toko: ${toko.warna}`] : []),
    ...(isi.gaya_bahasa ? [`Cara AI bicara: ${toko.gaya_bahasa}`] : []),
    ...(isi.jam_buka ? [`Buka: ${toko.jam_buka}`] : []),
    ...(isi.minimal_hari_pesan !== undefined
      ? [isi.minimal_hari_pesan === 0 ? "Bisa pesan untuk hari itu juga" : `Pesan minimal ${isi.minimal_hari_pesan} hari sebelumnya`]
      : []),
    ...(isi.kapasitas_harian !== undefined
      ? [isi.kapasitas_harian ? `Paling banyak ${isi.kapasitas_harian} pesanan per hari` : "Pesanan per hari tidak dibatasi"]
      : []),
    ...(isi.ongkir !== undefined
      ? [isi.ongkir === null ? "Pesanan tidak diantar" : isi.ongkir === 0 ? "Antar gratis" : `Ongkir ${rupiah(isi.ongkir)}`]
      : []),
    ...(isi.wilayah_antar ? [`Jangkauan antar: ${isi.wilayah_antar}`] : []),
  ];
}
