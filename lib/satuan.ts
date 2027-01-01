import { z } from "zod";
import { rupiah } from "./format";
import type { Produk } from "./tipe";

export const SATUAN_UMUM = ["loyang", "kotak", "toples", "buah", "potong"];

const AWALAN = /^(?:per\s+|\/\s*)/;

export const skemaSatuan = z
  .string()
  .trim()
  .toLowerCase()
  .max(20)
  .overwrite((satuan) => satuan.replace(AWALAN, ""));

export function tulisHarga({ harga, satuan }: Pick<Produk, "harga" | "satuan">): string {
  return satuan ? `${rupiah(harga)} per ${satuan}` : rupiah(harga);
}

export function tulisJumlah(jumlah: number, { satuan }: Pick<Produk, "satuan">): string {
  return satuan ? `${jumlah} ${satuan}` : String(jumlah);
}
