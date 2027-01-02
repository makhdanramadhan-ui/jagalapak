import { z } from "zod";
import { kirimUlangInstruksi } from "@/lib/db/pesanan";
import { bacaBody, idSah, kunciIdempotensi, skemaVersi, untukPenjual } from "@/lib/db/respons";

const skema = z.object({ versi: skemaVersi });

export const POST = untukPenjual<{ id: string }>(async (toko, request, { id }) => {
  const kunci = kunciIdempotensi(request);
  const { versi } = await bacaBody(request, skema);
  return kirimUlangInstruksi(toko.id, idSah(id), versi, kunci);
});
