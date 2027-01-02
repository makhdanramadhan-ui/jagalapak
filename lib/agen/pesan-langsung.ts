import type { CaraTerima, HasilAgen } from "@/lib/tipe";
import { rupiah, waktuTerima } from "@/lib/format";
import { siapkanDraf } from "./alat-toko";
import { hariDari } from "./hari-buka";
import { jamWib } from "./jam";
import type { Penyimpanan, PesananBerisi } from "./penyimpanan";
import { hariIniWib } from "./tanggal";

export type MasukanPesanan = {
  item: { produk_id: string; jumlah: number; detail: { nama: string; isi: string }[] }[];
  tanggal_ambil: string;
  jam_ambil: string;
  cara_terima: CaraTerima;
  alamat_antar?: string;
  ongkir_pilihan?: number;
  catatan?: string;
  total_dikonfirmasi: number;
};

export type HasilPesanLangsung = HasilAgen & {
  ringkasan: string;
  kode: string;
  versi: number;
  status: "menunggu";
};

function tulisRingkasan({ item, ...pesanan }: PesananBerisi, catatan?: string): string {
  const baris = item.map((i) => {
    const detail = Object.entries(i.detail).map(([nama, isi]) => `${nama}: ${isi}`);
    return `${i.jumlah}x ${i.nama_produk}${detail.length > 0 ? ` (${detail.join(", ")})` : ""}`;
  });
  const terima = pesanan.alamat_antar
    ? [`Diantar: ${waktuTerima(pesanan)}`, `Alamat: ${pesanan.alamat_antar}`]
    : [`Diambil: ${waktuTerima(pesanan)}`];
  return [...baris, ...terima, ...(catatan ? [`Catatan: ${catatan}`] : [])].join("\n");
}

export async function pesanLangsung(
  { penyimpanan, sekarang = new Date() }: { penyimpanan: Penyimpanan; sekarang?: Date },
  { pelangganId, kunci, ...masukan }: MasukanPesanan & { pelangganId: string; kunci: string },
): Promise<HasilPesanLangsung> {
  const pelanggan = await penyimpanan.ambilPelanggan(pelangganId);
  const toko = await penyimpanan.ambilToko(pelanggan.toko_id);
  const konteks = { penyimpanan, toko, pelanggan, hariIni: hariIniWib(sekarang), jamSekarang: jamWib(sekarang) };

  const { draf, versiLama } = await siapkanDraf(konteks, {
    item: masukan.item,
    tanggal_ambil: masukan.tanggal_ambil,
    hari_ambil: hariDari(masukan.tanggal_ambil),
    jam_ambil: masukan.jam_ambil,
    cara_terima: masukan.cara_terima,
    alamat_antar: masukan.alamat_antar,
    catatan: masukan.catatan,
  });
  const pesanan = await penyimpanan.ajukanPesananLangsung(draf, {
    kunci,
    totalDikonfirmasi: masukan.total_dikonfirmasi,
    versi: versiLama,
  });
  return {
    pesananId: pesanan.id,
    kode: pesanan.kode,
    versi: pesanan.versi ?? 1,
    status: "menunggu",
    ringkasan: tulisRingkasan(pesanan, masukan.catatan),
    balasan: `Pesanan ${pesanan.kode} sudah masuk, Kak. Totalnya ${rupiah(pesanan.total)}. Owner cek dulu ya, nanti saya kabari di sini.`,
    kejadian: "pesanan_baru",
  };
}
