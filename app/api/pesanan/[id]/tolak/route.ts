import { z } from "zod";
import { tolakPesanan } from "@/lib/db/pesanan";
import { bacaBody, idSah, kunciIdempotensi, skemaVersi, untukPenjual } from "@/lib/db/respons";

const skema = z.object({ versi: skemaVersi, alasan: z.string().trim().min(1).max(300) });

export const POST = untukPenjual<{ id: string }>(async (toko, request, { id }) => {
  const { versi, alasan } = await bacaBody(request, skema);
  return tolakPesanan(toko.id, idSah(id), versi, alasan, kunciIdempotensi(request));
});
