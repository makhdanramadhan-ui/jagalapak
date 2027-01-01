import type { CaraTerima, HasilAgen } from "@/lib/tipe";
import { rupiah, waktuTerima } from "@/lib/format";
import { buatAlatToko, type HasilSampingToko, type KonteksToko } from "./alat-toko";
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
  catatan?: string;
};

export type HasilPesanLangsung = HasilAgen & { ringkasan: string };

async function pakaiAlat(konteks: KonteksToko, nama: string, masukan: unknown): Promise<HasilSampingToko> {
  const { alat, samping } = buatAlatToko(konteks);
  await alat.find((a) => a.nama === nama)?.jalankan(masukan);
  return samping;
}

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
  { pelangganId, ...masukan }: MasukanPesanan & { pelangganId: string },
): Promise<HasilPesanLangsung> {
  const pelanggan = await penyimpanan.ambilPelanggan(pelangganId);
  const toko = await penyimpanan.ambilToko(pelanggan.toko_id);
  const konteks = { penyimpanan, toko, pelanggan, hariIni: hariIniWib(sekarang), jamSekarang: jamWib(sekarang) };

  const { pesananId } = await pakaiAlat(konteks, "simpan_draf", {
    ...masukan,
    hari_ambil: hariDari(masukan.tanggal_ambil),
  });
  const { tagihan } = await pakaiAlat(konteks, "ajukan_pesanan", { pesanan_id: pesananId });

  const pesanan = (await penyimpanan.pesananPelanggan(pelangganId, 1)).find((p) => p.id === pesananId);
  if (!pesanan) throw new Error(`Pesanan ${pesananId} tidak terbaca setelah diajukan`);
  const dasar = { pesananId, ringkasan: tulisRingkasan(pesanan, masukan.catatan) };
  if (tagihan) {
    return {
      ...dasar,
      balasan: `Pesanan ${pesanan.kode} sudah dicatat, Kak. Silakan dibayar dulu supaya diproses ya.\n\n${tagihan}`,
      fotoUrl: toko.qris_url ?? undefined,
    };
  }
  return {
    ...dasar,
    balasan: `Pesanan ${pesanan.kode} sudah masuk, Kak. Totalnya ${rupiah(pesanan.total)}. Owner cek dulu ya, nanti saya kabari di sini.`,
    kejadian: "pesanan_baru",
  };
}
