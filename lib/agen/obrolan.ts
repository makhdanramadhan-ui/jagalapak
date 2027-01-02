import type { Pendampingan, PesanPendamping } from "@/lib/tipe";
import { bantuOwner, PILIHAN_ASISTEN, SAPAAN_ASISTEN } from "./agen-asisten";
import { dampingiPenjual, SAPAAN, sesiTerbaru } from "./agen-pendamping";
import type { KebutuhanAgen } from "./agen-toko";
import { ambilKemajuan } from "./alat-pendamping";
import { GalatAlat } from "./galat";
import type { Kantor } from "./kantor";
import type { Penyimpanan } from "./penyimpanan";

export const BATAS_PANJANG_PESAN = 1000;
const BATAS_TAMPIL = 200;
const BATAS_PESAN_PER_MENIT = 10;
const SATU_MENIT_DETIK = 60;

export class TerlaluSering extends Error {
  constructor() {
    super("Pelan-pelan saja. Tunggu sebentar, lalu kirim lagi.");
    this.name = "TerlaluSering";
  }
}

function pesanSapaan(tokoId: string, sudahBuka: boolean, sebelum: PesanPendamping | undefined): PesanPendamping {
  return {
    id: tokoId,
    toko_id: tokoId,
    dari: "agen",
    isi: sudahBuka ? SAPAAN_ASISTEN : SAPAAN,
    pilihan: sudahBuka ? PILIHAN_ASISTEN : [],
    tersimpan: [],
    dibuat_pada: sebelum?.dibuat_pada ?? new Date().toISOString(),
  };
}

export async function bacaObrolan(penyimpanan: Penyimpanan, tokoId: string): Promise<Pendampingan> {
  const [toko, riwayatMentah, kemajuan] = await Promise.all([
    penyimpanan.ambilToko(tokoId),
    penyimpanan.riwayatPendamping(tokoId, BATAS_TAMPIL),
    ambilKemajuan(penyimpanan, tokoId),
  ]);
  const riwayat = toko.status === "aktif" ? riwayatMentah : sesiTerbaru(riwayatMentah);
  const pesan = riwayat.length < BATAS_TAMPIL ? [pesanSapaan(tokoId, toko.status === "aktif", riwayat[0]), ...riwayat] : riwayat;
  return { pesan, kemajuan };
}

export async function ulangObrolan(penyimpanan: Penyimpanan, tokoId: string): Promise<Pendampingan> {
  const toko = await penyimpanan.ambilToko(tokoId);
  if (toko.status === "aktif") {
    throw new GalatAlat("status_tidak_sesuai", "Toko yang sudah buka tidak bisa diulang dari awal.");
  }
  const [produk, pengetahuan] = await Promise.all([
    penyimpanan.produkAktif(tokoId),
    penyimpanan.daftarPengetahuan(tokoId),
  ]);
  await Promise.all([
    ...produk.map((p) => penyimpanan.nonaktifkanProduk(tokoId, p.id)),
    ...pengetahuan.map((p) => penyimpanan.hapusPengetahuan(tokoId, p.id)),
  ]);
  await penyimpanan.ubahToko(tokoId, {
    nama: null,
    slug: null,
    deskripsi: "",
    alamat: "",
    jam_buka: "",
    warna: "cokelat",
    minimal_hari_pesan: null,
    kapasitas_harian: null,
    cara_bayar: null,
    qris_url: null,
    rekening: "",
    nama_penerima: "",
    ongkir: null,
    wilayah_antar: "",
    langkah_dilewati: [],
  });
  await penyimpanan.simpanPesanPendamping({ toko_id: tokoId, dari: "agen", isi: SAPAAN, pilihan: [], tersimpan: [] });
  return bacaObrolan(penyimpanan, tokoId);
}

export async function kirimObrolan(
  kebutuhan: KebutuhanAgen & { kantor: Kantor },
  { tokoId, pesan }: { tokoId: string; pesan: string },
): Promise<Pendampingan> {
  const { penyimpanan } = kebutuhan;
  if (!(await penyimpanan.pakaiKuota(`pendamping:${tokoId}`, BATAS_PESAN_PER_MENIT, SATU_MENIT_DETIK))) {
    throw new TerlaluSering();
  }
  await penyimpanan.simpanPesanPendamping({ toko_id: tokoId, dari: "penjual", isi: pesan, pilihan: [], tersimpan: [] });
  const { status } = await penyimpanan.ambilToko(tokoId);
  const jawab = status === "aktif" ? bantuOwner : dampingiPenjual;
  const { balasan, pilihan, tersimpan } = await jawab(kebutuhan, { tokoId, pesan });
  await penyimpanan.simpanPesanPendamping({ toko_id: tokoId, dari: "agen", isi: balasan, pilihan, tersimpan });
  return bacaObrolan(penyimpanan, tokoId);
}
