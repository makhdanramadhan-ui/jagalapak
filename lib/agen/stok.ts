import type { Produk } from "@/lib/tipe";

export type StokDitahan = { produk_id: string; jumlah: number }[];

type Barang = Pick<Produk, "id" | "stok">;

export function stokPenjual<T extends Barang>(produk: T[], ditahan: StokDitahan) {
  const jumlah = new Map(ditahan.map((d) => [d.produk_id, d.jumlah]));
  return produk.map((p) => {
    const stok_ditahan = jumlah.get(p.id) ?? 0;
    return { ...p, stok_ditahan, stok_tersedia: Math.max(0, p.stok - stok_ditahan) };
  });
}

export function stokTersedia<T extends Barang>(produk: T[], ditahan: StokDitahan): T[] {
  return stokPenjual(produk, ditahan).map((p, i) => ({ ...produk[i], stok: p.stok_tersedia }));
}
