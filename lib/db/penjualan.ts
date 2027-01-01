import "server-only";
import type { Ringkasan } from "@/lib/tipe";
import { hasilWajib } from "./galat";
import { dbServer } from "./klien";
import { susunRingkasan, type PenjualanSah } from "./ringkasan";

const BARIS_PER_HALAMAN = 1000;

type Mutasi = {
  id: string;
  pesanan_id: string;
  jenis: "penjualan" | "refund";
  nilai: number;
  terjadi_pada: string;
};

type PesananRingkasItem = {
  id: string;
  pelanggan: { kanal: string };
  pesanan_item: { produk_id: string; nama_produk: string; jumlah: number }[];
};

export async function ringkasanPenjualan(tokoId: string, dari: string, sampai: string): Promise<Ringkasan> {
  const db = dbServer();
  const mutasi: Mutasi[] = [];
  for (let mulai = 0; ; mulai += BARIS_PER_HALAMAN) {
    const halaman = hasilWajib<Mutasi[]>(
      await db
        .from("mutasi_penjualan")
        .select("id, pesanan_id, jenis, nilai, terjadi_pada")
        .eq("toko_id", tokoId)
        .gte("terjadi_pada", `${dari}T00:00:00+07:00`)
        .lte("terjadi_pada", `${sampai}T23:59:59.999+07:00`)
        .order("id")
        .range(mulai, mulai + BARIS_PER_HALAMAN - 1),
      "Membaca mutasi penjualan",
    );
    mutasi.push(...halaman);
    if (halaman.length < BARIS_PER_HALAMAN) break;
  }
  if (mutasi.length === 0) return susunRingkasan([], dari, sampai);

  const ids = [...new Set(mutasi.map((m) => m.pesanan_id))];
  const pesanan = new Map<string, { kanal: string; item: { produk_id: string; nama_produk: string; jumlah: number }[] }>();
  for (let i = 0; i < ids.length; i += 200) {
    const sebagian = ids.slice(i, i + 200);
    const baris = hasilWajib<PesananRingkasItem[]>(
      await db
        .from("pesanan")
        .select("id, pelanggan!inner(kanal), pesanan_item!pesanan_item_pesanan_id_fkey(produk_id, nama_produk, jumlah)")
        .eq("toko_id", tokoId)
        .in("id", sebagian)
        .returns<PesananRingkasItem[]>(),
      "Membaca pesanan penjualan",
    );
    for (const p of baris) {
      pesanan.set(p.id, { kanal: p.pelanggan.kanal, item: p.pesanan_item });
    }
  }

  const penjualan: PenjualanSah[] = mutasi
    .filter((m) => pesanan.get(m.pesanan_id)?.kanal !== "uji")
    .map((m) => ({
      nilai: m.nilai,
      terjadi_pada: m.terjadi_pada,
      jenis: m.jenis,
      pesanan_item: pesanan.get(m.pesanan_id)?.item ?? [],
    }));
  return susunRingkasan(penjualan, dari, sampai);
}
