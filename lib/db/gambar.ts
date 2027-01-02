import "server-only";
import { randomUUID } from "node:crypto";
import { GalatApi } from "./galat";
import { dbServer } from "./klien";

const BUCKET_FOTO = "foto";
const BATAS_FOTO = 4 * 1024 * 1024;

export type Gambar = { isi: Uint8Array<ArrayBuffer>; ekstensi: string; mime: string };

export function jenisGambar(isi: Uint8Array): Omit<Gambar, "isi"> | null {
  const teks = (dari: number, sampai: number) => String.fromCharCode(...isi.subarray(dari, sampai));
  if (isi[0] === 0xff && isi[1] === 0xd8 && isi[2] === 0xff) return { ekstensi: "jpg", mime: "image/jpeg" };
  if (isi[0] === 0x89 && teks(1, 4) === "PNG") return { ekstensi: "png", mime: "image/png" };
  if (teks(0, 4) === "RIFF" && teks(8, 12) === "WEBP") return { ekstensi: "webp", mime: "image/webp" };
  return null;
}

export async function bacaGambarMasuk(foto: unknown): Promise<Gambar> {
  if (!(foto instanceof Blob)) throw new GalatApi("masukan_tidak_valid", "Pilih fotonya dulu.");
  if (foto.size > BATAS_FOTO) throw new GalatApi("foto_terlalu_besar");
  const isi = new Uint8Array(await foto.arrayBuffer());
  const jenis = jenisGambar(isi);
  if (!jenis) throw new GalatApi("format_foto_tidak_sah");
  return { isi, ...jenis };
}

export async function simpanFotoPublik(folder: string, { isi, ekstensi, mime }: Gambar): Promise<string> {
  const jalur = `${folder}/${randomUUID()}.${ekstensi}`;
  const penyimpanan = dbServer().storage.from(BUCKET_FOTO);
  const { error } = await penyimpanan.upload(jalur, isi, { contentType: mime, cacheControl: "31536000" });
  if (error) throw new Error(`Mengunggah foto: ${error.message}`);
  return penyimpanan.getPublicUrl(jalur).data.publicUrl;
}

export async function periksaFotoToko(folder: string, url: string) {
  const nama = url.split("/").pop() ?? "";
  const penyimpanan = dbServer().storage.from(BUCKET_FOTO);
  const jalur = `${folder}/${nama}`;
  if (!/^[a-f0-9-]{36}\.(jpg|png|webp)$/.test(nama) || url !== penyimpanan.getPublicUrl(jalur).data.publicUrl) {
    throw new GalatApi("masukan_tidak_valid", "Pilih foto yang diunggah untuk toko ini.");
  }
  const { data, error } = await penyimpanan.exists(jalur);
  if (error) throw new GalatApi("layanan_tidak_tersedia");
  if (!data) throw new GalatApi("masukan_tidak_valid", "Foto toko tidak ditemukan.");
}
