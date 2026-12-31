import "server-only";
import type { Ringkasan } from "@/lib/tipe";
import { hasilWajib } from "./galat";
import { dbServer } from "./klien";
import { susunRingkasan, type PenjualanSah } from "./ringkasan";

const BARIS_PER_HALAMAN = 1000;

export async function ringkasanPenjualan(tokoId: string, dari: string, sampai: string): Promise<Ringkasan> {
  const db = dbServer();
  const penjualan: PenjualanSah[] = [];
  for (let mulai = 0; ; mulai += BARIS_PER_HALAMAN) {
    const halaman: PenjualanSah[] = hasilWajib(
      await db
        .from("pesanan")
        .select("total, diputuskan_pada, pelanggan!inner(kanal), pesanan_item(produk_id, nama_produk, jumlah)")
        .eq("toko_id", tokoId)
        .in("status", ["disetujui", "selesai"])
        .neq("pelanggan.kanal", "uji")
        .gte("diputuskan_pada", `${dari}T00:00:00+07:00`)
        .lte("diputuskan_pada", `${sampai}T23:59:59.999+07:00`)
        .order("id")
        .range(mulai, mulai + BARIS_PER_HALAMAN - 1),
      "Membaca penjualan",
    );
    penjualan.push(...halaman);
    if (halaman.length < BARIS_PER_HALAMAN) break;
  }
  return susunRingkasan(penjualan, dari, sampai);
}
