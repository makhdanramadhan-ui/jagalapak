import { bacaGambarMasuk } from "@/lib/db/gambar";
import { wajibKuota } from "@/lib/db/kuota";
import { untukPenjual } from "@/lib/db/respons";
import { pasangQris } from "@/lib/pembayaran";

export const maxDuration = 60;

export const POST = untukPenjual(async (toko, request) => {
  await wajibKuota(`qris:${toko.id}`, 10, 600);
  const isian = await request.formData().catch(() => null);
  return pasangQris(toko, await bacaGambarMasuk(isian?.get("foto")));
});
