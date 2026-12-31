import type { Pendampingan, PesanPendamping } from "@/lib/tipe";
import { dampingiPenjual, SAPAAN } from "./agen-pendamping";
import type { KebutuhanAgen } from "./agen-toko";
import { ambilKemajuan } from "./alat-pendamping";
import type { Penyimpanan } from "./penyimpanan";

export const BATAS_PANJANG_PESAN = 1000;
const BATAS_TAMPIL = 200;
const BATAS_PESAN_PER_MENIT = 10;
const SATU_MENIT_DETIK = 60;

export class TerlaluSering extends Error {
  constructor() {
    super("Pelan-pelan saja, Kak. Tunggu sebentar, lalu kirim lagi.");
    this.name = "TerlaluSering";
  }
}

function pesanSapaan(tokoId: string, sebelum: PesanPendamping | undefined): PesanPendamping {
  return {
    id: tokoId,
    toko_id: tokoId,
    dari: "agen",
    isi: SAPAAN,
    pilihan: [],
    tersimpan: [],
    dibuat_pada: sebelum?.dibuat_pada ?? new Date().toISOString(),
  };
}

export async function bacaObrolan(penyimpanan: Penyimpanan, tokoId: string): Promise<Pendampingan> {
  const [riwayat, kemajuan] = await Promise.all([
    penyimpanan.riwayatPendamping(tokoId, BATAS_TAMPIL),
    ambilKemajuan(penyimpanan, tokoId),
  ]);
  const pesan = riwayat.length < BATAS_TAMPIL ? [pesanSapaan(tokoId, riwayat[0]), ...riwayat] : riwayat;
  return { pesan, kemajuan };
}

export async function kirimObrolan(
  kebutuhan: KebutuhanAgen,
  { tokoId, pesan }: { tokoId: string; pesan: string },
): Promise<Pendampingan> {
  const { penyimpanan } = kebutuhan;
  if (!(await penyimpanan.pakaiKuota(`pendamping:${tokoId}`, BATAS_PESAN_PER_MENIT, SATU_MENIT_DETIK))) {
    throw new TerlaluSering();
  }
  await penyimpanan.simpanPesanPendamping({ toko_id: tokoId, dari: "penjual", isi: pesan, pilihan: [], tersimpan: [] });
  const { balasan, pilihan, tersimpan } = await dampingiPenjual(kebutuhan, { tokoId, pesan });
  await penyimpanan.simpanPesanPendamping({ toko_id: tokoId, dari: "agen", isi: balasan, pilihan, tersimpan });
  return bacaObrolan(penyimpanan, tokoId);
}
