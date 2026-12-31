import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Produk } from "@/lib/tipe";
import { GalatApi, hasilWajib } from "./galat";
import { dbServer } from "./klien";

const BATAS_FOTO = 4 * 1024 * 1024;
const BUCKET = "foto";

const kolom = {
  nama: z.string().trim().min(1).max(80),
  deskripsi: z.string().trim().max(500),
  harga: z.number().int().min(1).max(100_000_000),
  cara_jual: z.enum(["siap", "preorder"]),
  stok: z.number().int().min(0).max(100_000),
  detail_wajib: z.array(z.string().trim().min(1).max(40)).max(6),
  aktif: z.boolean(),
};

export const skemaProdukBaru = z.object({
  ...kolom,
  deskripsi: kolom.deskripsi.default(""),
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
  return hasilWajib(
    await dbServer().from("produk").update(isi).eq("toko_id", tokoId).eq("id", id).select("*").maybeSingle<Produk>(),
    "Mengubah kue",
  );
}

export function jenisGambar(isi: Uint8Array): { ekstensi: string; mime: string } | null {
  const teks = (dari: number, sampai: number) => String.fromCharCode(...isi.subarray(dari, sampai));
  if (isi[0] === 0xff && isi[1] === 0xd8 && isi[2] === 0xff) return { ekstensi: "jpg", mime: "image/jpeg" };
  if (isi[0] === 0x89 && teks(1, 4) === "PNG") return { ekstensi: "png", mime: "image/png" };
  if (teks(0, 4) === "RIFF" && teks(8, 12) === "WEBP") return { ekstensi: "webp", mime: "image/webp" };
  return null;
}

export async function simpanFoto(tokoId: string, produkId: string, foto: unknown): Promise<Produk> {
  if (!(foto instanceof File)) throw new GalatApi("masukan_tidak_valid", "Pilih fotonya dulu ya, Kak.");
  if (foto.size > BATAS_FOTO) throw new GalatApi("masukan_tidak_valid", "Fotonya terlalu besar. Pilih foto lain ya, Kak.");
  const isi = new Uint8Array(await foto.arrayBuffer());
  const jenis = jenisGambar(isi);
  if (!jenis) throw new GalatApi("masukan_tidak_valid", "File itu bukan foto. Pilih foto dari galeri ya, Kak.");

  const db = dbServer();
  hasilWajib(
    await db.from("produk").select("id").eq("toko_id", tokoId).eq("id", produkId).maybeSingle<{ id: string }>(),
    "Membaca kue",
  );
  const jalur = `${tokoId}/${produkId}/${randomUUID()}.${jenis.ekstensi}`;
  const penyimpanan = db.storage.from(BUCKET);
  const { error } = await penyimpanan.upload(jalur, isi, { contentType: jenis.mime, cacheControl: "31536000" });
  if (error) throw new Error(`Mengunggah foto: ${error.message}`);
  return ubahProduk(tokoId, produkId, { foto_url: penyimpanan.getPublicUrl(jalur).data.publicUrl });
}
