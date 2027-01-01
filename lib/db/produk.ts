import "server-only";
import { z } from "zod";
import { skemaSatuan } from "@/lib/satuan";
import type { Produk } from "@/lib/tipe";
import { GalatApi, hasilWajib } from "./galat";
import { periksaMenu } from "./menu";
import { bacaGambarMasuk, simpanFotoPublik } from "./gambar";
import { dbServer } from "./klien";

const kolom = {
  nama: z.string().trim().min(1).max(80),
  deskripsi: z.string().trim().max(500),
  harga: z.number().int().min(1).max(100_000_000),
  satuan: skemaSatuan,
  cara_jual: z.enum(["siap", "preorder"]),
  stok: z.number().int().min(0).max(100_000),
  detail_wajib: z.array(z.string().trim().min(1).max(40)).max(6),
  aktif: z.boolean(),
};

export const skemaProdukBaru = z.object({
  ...kolom,
  deskripsi: kolom.deskripsi.default(""),
  satuan: kolom.satuan.default(""),
  stok: kolom.stok.default(0),
  detail_wajib: kolom.detail_wajib.default([]),
  aktif: kolom.aktif.default(true),
});
export const skemaProduk = z
  .object(kolom)
  .partial()
  .refine((isi) => Object.keys(isi).length > 0);

export async function daftarProduk(tokoId: string): Promise<Produk[]> {
  return hasilWajib(
    await dbServer()
      .from("produk")
      .select("*")
      .eq("toko_id", tokoId)
      .order("aktif", { ascending: false })
      .order("nama"),
    "Membaca kue",
  );
}

export async function buatProduk(tokoId: string, isi: z.output<typeof skemaProdukBaru>): Promise<Produk> {
  await periksaMenu(tokoId, isi);
  return hasilWajib(
    await dbServer().from("produk").insert({ ...isi, toko_id: tokoId }).select("*").single<Produk>(),
    "Menambah kue",
  );
}

export async function ubahProduk(
  tokoId: string,
  id: string,
  isi: z.output<typeof skemaProduk> | { foto_url: string },
): Promise<Produk> {
  const db = dbServer();
  type Menu = Pick<Produk, "nama" | "deskripsi">;
  let lama: Menu | undefined;
  if (!("foto_url" in isi) && (isi.nama !== undefined || isi.deskripsi !== undefined || isi.aktif)) {
    lama = hasilWajib(
      await db.from("produk").select("nama,deskripsi").eq("toko_id", tokoId).eq("id", id).maybeSingle<Menu>(),
      "Membaca kue",
    );
    const nama = isi.nama ?? lama.nama;
    const deskripsi = isi.deskripsi ?? lama.deskripsi;
    if (isi.aktif || nama !== lama.nama || deskripsi !== lama.deskripsi) {
      await periksaMenu(tokoId, { nama, deskripsi });
    }
  }
  const tulis = db.from("produk").update(isi).eq("toko_id", tokoId).eq("id", id);
  if (lama) tulis.match(lama);
  const hasil = await tulis.select("*").maybeSingle<Produk>();
  if (lama && !hasil.error && !hasil.data) throw new GalatApi("versi_berubah", "Menu berubah. Muat ulang lalu coba lagi.");
  return hasilWajib(hasil, "Mengubah kue");
}

export async function simpanFoto(tokoId: string, produkId: string, foto: unknown): Promise<Produk> {
  const gambar = await bacaGambarMasuk(foto);
  hasilWajib(
    await dbServer().from("produk").select("id").eq("toko_id", tokoId).eq("id", produkId).maybeSingle<{ id: string }>(),
    "Membaca kue",
  );
  return ubahProduk(tokoId, produkId, { foto_url: await simpanFotoPublik(`${tokoId}/${produkId}`, gambar) });
}
