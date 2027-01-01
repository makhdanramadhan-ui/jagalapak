import { bacaGambarMasuk } from "@/lib/db/gambar";
import { wajibKuota } from "@/lib/db/kuota";
import { formulirFoto, untukPenjual } from "@/lib/db/respons";
import { pasangSampul, tokoPenjual } from "@/lib/db/toko";

export const POST = untukPenjual(async (toko, request) => {
  await wajibKuota(`sampul:${toko.id}`, 10, 600);
  return tokoPenjual(await pasangSampul(toko.id, await bacaGambarMasuk(await formulirFoto(request))));
});
