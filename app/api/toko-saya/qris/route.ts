import { bacaGambarMasuk } from "@/lib/db/gambar";
import { wajibKuota } from "@/lib/db/kuota";
import { formulirFoto, untukPenjual } from "@/lib/db/respons";
import { pasangQris } from "@/lib/pembayaran";
import { tokoPenjual } from "@/lib/db/toko";

export const maxDuration = 60;

export const POST = untukPenjual(async (toko, request) => {
  await wajibKuota(`qris:${toko.id}`, 10, 600);
  return tokoPenjual(await pasangQris(toko, await bacaGambarMasuk(await formulirFoto(request))));
});
