import { z } from "zod";
import { kirimUlangNota } from "@/lib/db/pesanan";
import { bacaBody, skemaVersi, idSah, kunciIdempotensi, untukPenjual } from "@/lib/db/respons";

export const POST = untukPenjual<{ id: string }>(async (toko, request, { id }) => {
  const { versi, terbit_ulang } = await bacaBody(request, z.object({ versi: skemaVersi, terbit_ulang: z.boolean() }));
  return kirimUlangNota(toko.id, idSah(id), versi, terbit_ulang, kunciIdempotensi(request));
});
