import { z } from "zod";
import { tolakPesanan } from "@/lib/db/pesanan";
import { bacaBody, idSah, untukPenjual } from "@/lib/db/respons";

const skema = z.object({ alasan: z.string().trim().min(1).max(300) });

export const POST = untukPenjual<{ id: string }>(async (toko, request, { id }) => {
  const { alasan } = await bacaBody(request, skema);
  return tolakPesanan(toko.id, idSah(id), alasan);
});
