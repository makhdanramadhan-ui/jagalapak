import type { Pendampingan, PesanPendamping } from "@/lib/tipe";
import { bantuOwner, PILIHAN_ASISTEN, SAPAAN_ASISTEN } from "./agen-asisten";
import { dampingiPenjual, SAPAAN } from "./agen-pendamping";
import type { KebutuhanAgen } from "./agen-toko";
import { ambilKemajuan } from "./alat-pendamping";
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
  const [toko, riwayat, kemajuan] = await Promise.all([
    penyimpanan.ambilToko(tokoId),
    penyimpanan.riwayatPendamping(tokoId, BATAS_TAMPIL),
    ambilKemajuan(penyimpanan, tokoId),
  ]);
  const pesan = riwayat.length < BATAS_TAMPIL ? [pesanSapaan(tokoId, toko.status === "aktif", riwayat[0]), ...riwayat] : riwayat;
  return { pesan, kemajuan };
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
