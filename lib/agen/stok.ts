import type { Produk } from "@/lib/tipe";

export type StokDitahan = { produk_id: string; jumlah: number }[];

export function stokTersedia(produk: Produk[], ditahan: StokDitahan): Produk[] {
  const jumlah = new Map(ditahan.map((d) => [d.produk_id, d.jumlah]));
  return produk.map((p) => ({ ...p, stok: Math.max(0, p.stok - (jumlah.get(p.id) ?? 0)) }));
}
