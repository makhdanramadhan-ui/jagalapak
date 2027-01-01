import type { Produk } from "./tipe";

const JUMLAH_SARAN = 3;

export function saranChat(produk: Pick<Produk, "nama">[]): string[] {
  return produk.slice(0, JUMLAH_SARAN).map((p) => `Mau pesan ${p.nama}`);
}
