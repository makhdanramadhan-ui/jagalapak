import { bacaGambarMasuk } from "@/lib/db/gambar";
import { wajibKuota } from "@/lib/db/kuota";
import { untukPenjual } from "@/lib/db/respons";
import { pasangLogo } from "@/lib/db/toko";

export const POST = untukPenjual(async (toko, request) => {
  await wajibKuota(`logo:${toko.id}`, 10, 600);
  const isian = await request.formData().catch(() => null);
  return pasangLogo(toko.id, await bacaGambarMasuk(isian?.get("foto")));
});
