import type { Pesan, Produk, Toko } from "@/lib/tipe";
import { kirim } from "./api";

const SISI_TERPANJANG = 1400;
const MUTU = 0.82;

async function kecilkan(foto: File): Promise<Blob> {
  const gambar = await createImageBitmap(foto).catch(() => {
    throw new Error("Foto itu tidak bisa dibuka. Pilih foto lain.");
  });
  const skala = Math.min(1, SISI_TERPANJANG / Math.max(gambar.width, gambar.height));
  const kanvas = document.createElement("canvas");
  kanvas.width = Math.round(gambar.width * skala);
  kanvas.height = Math.round(gambar.height * skala);
  const kuas = kanvas.getContext("2d")!;
  kuas.fillStyle = "#fff";
  kuas.fillRect(0, 0, kanvas.width, kanvas.height);
  kuas.drawImage(gambar, 0, 0, kanvas.width, kanvas.height);
  gambar.close();
  return new Promise((selesai, gagal) =>
    kanvas.toBlob((hasil) => (hasil ? selesai(hasil) : gagal(new Error("Foto gagal disiapkan."))), "image/jpeg", MUTU),
  );
}

async function unggah<T>(alamat: string, foto: File, kunci?: string): Promise<T> {
  const isian = new FormData();
  isian.set("foto", await kecilkan(foto), "foto.jpg");
  return kirim<T>("POST", alamat, isian, kunci);
}

export const unggahFoto = (produkId: string, foto: File) => unggah<Produk>(`/api/produk/${produkId}/foto`, foto);
export const unggahQris = (foto: File) => unggah<Toko>("/api/toko-saya/qris", foto);
export const unggahLogo = (foto: File) => unggah<Toko>("/api/toko-saya/logo", foto);
export const kirimFotoChat = (slug: string, foto: File, kunci?: string) =>
  unggah<Pesan[]>(`/api/toko/${slug}/chat/foto`, foto, kunci);
