import { bacaGambarMasuk } from "@/lib/db/gambar";
import { wajibKuota } from "@/lib/db/kuota";
import { formulirFoto, untukPenjual } from "@/lib/db/respons";
import { pasangLogo, tokoPenjual } from "@/lib/db/toko";

export const POST = untukPenjual(async (toko, request) => {
  await wajibKuota(`logo:${toko.id}`, 10, 600);
  return tokoPenjual(await pasangLogo(toko.id, await bacaGambarMasuk(await formulirFoto(request))));
});
