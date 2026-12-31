import type { Produk } from "@/lib/tipe";
import { api } from "./api";

const SISI_TERPANJANG = 1400;
const MUTU = 0.82;

async function kecilkan(foto: File): Promise<Blob> {
  const gambar = await createImageBitmap(foto).catch(() => {
    throw new Error("Foto itu tidak bisa dibuka. Pilih foto lain ya, Kak.");
  });
  const skala = Math.min(1, SISI_TERPANJANG / Math.max(gambar.width, gambar.height));
  const kanvas = document.createElement("canvas");
  kanvas.width = Math.round(gambar.width * skala);
  kanvas.height = Math.round(gambar.height * skala);
  kanvas.getContext("2d")!.drawImage(gambar, 0, 0, kanvas.width, kanvas.height);
  gambar.close();
  return new Promise((selesai, gagal) =>
    kanvas.toBlob((hasil) => (hasil ? selesai(hasil) : gagal(new Error("Foto gagal disiapkan."))), "image/jpeg", MUTU),
  );
}

export async function unggahFoto(produkId: string, foto: File): Promise<Produk> {
  const isian = new FormData();
  isian.set("foto", await kecilkan(foto), "foto.jpg");
  return api<Produk>(`/api/produk/${produkId}/foto`, { method: "POST", body: isian });
}
