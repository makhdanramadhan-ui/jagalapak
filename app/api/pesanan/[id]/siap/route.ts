import { z } from "zod";
import { siapkanPesanan } from "@/lib/db/pesanan";
import { bacaBody, idSah, kunciIdempotensi, skemaVersi, untukPenjual } from "@/lib/db/respons";

const skema = z.object({ versi: skemaVersi });

export const POST = untukPenjual<{ id: string }>(async (toko, request, { id }) => {
  const { versi } = await bacaBody(request, skema);
  return siapkanPesanan(toko.id, idSah(id), versi, kunciIdempotensi(request));
});
