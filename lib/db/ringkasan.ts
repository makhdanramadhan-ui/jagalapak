import type { Ringkasan } from "@/lib/tipe";

export type PenjualanSah = {
  nilai: number;
  terjadi_pada: string;
  jenis: "penjualan" | "refund";
  pesanan_item?: { produk_id: string; nama_produk: string; jumlah: number }[];
};

const HARI_MS = 86_400_000;
const JUMLAH_TERLARIS = 5;

export function tanggalWib(waktu: string | Date): string {
  return new Date(waktu).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
}

export function susunRingkasan(penjualan: PenjualanSah[], dari: string, sampai: string): Ringkasan {
  const harian = new Map<string, { total: number; jumlah_pesanan: number }>();
  for (let hari = Date.parse(dari); hari <= Date.parse(sampai); hari += HARI_MS) {
    harian.set(new Date(hari).toISOString().slice(0, 10), { total: 0, jumlah_pesanan: 0 });
  }
  const terlaris = new Map<string, { produk_id: string; nama_produk: string; jumlah: number }>();
  for (const { nilai, terjadi_pada, jenis, pesanan_item } of penjualan) {
    const hari = harian.get(tanggalWib(terjadi_pada));
    if (!hari) continue;
    hari.total += nilai;
    if (jenis !== "penjualan") continue;
    hari.jumlah_pesanan += 1;
    for (const { produk_id, nama_produk, jumlah } of pesanan_item ?? []) {
      const kue = terlaris.get(produk_id) ?? { produk_id, nama_produk, jumlah: 0 };
      kue.jumlah += jumlah;
      terlaris.set(produk_id, kue);
    }
  }
  const baris = [...harian].map(([tanggal, isi]) => ({ tanggal, ...isi }));
  return {
    total_penjualan: baris.reduce((jumlah, h) => jumlah + h.total, 0),
    jumlah_pesanan: baris.reduce((jumlah, h) => jumlah + h.jumlah_pesanan, 0),
    harian: baris,
    terlaris: [...terlaris.values()].sort((a, b) => b.jumlah - a.jumlah).slice(0, JUMLAH_TERLARIS),
  };
}
