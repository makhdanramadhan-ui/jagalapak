import { z } from "zod";
import { batalkanRefund } from "@/lib/db/pesanan";
import { bacaBody, idSah, kunciIdempotensi, skemaVersi, untukPenjual } from "@/lib/db/respons";

const skema = z.object({
  versi: skemaVersi,
  alasan: z.string().trim().min(1).max(300),
});

export const POST = untukPenjual<{ id: string; refundId: string }>(async (toko, request, { id, refundId }) => {
  const kunci = kunciIdempotensi(request);
  const masukan = await bacaBody(request, skema);
  return batalkanRefund(toko.id, idSah(id), idSah(refundId), masukan, kunci);
});
