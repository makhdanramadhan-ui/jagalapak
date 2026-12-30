import type { Produk } from "@/lib/tipe";
import { slugDariNama } from "./format";

export function temukanProduk(produk: Produk[], acuan: string): Produk | undefined {
  const id = acuan.trim().replace(/^id[\s:]+/i, "");
  return produk.find((p) => p.id === id) ?? produk.find((p) => slugDariNama(p.nama) === slugDariNama(id));
}
