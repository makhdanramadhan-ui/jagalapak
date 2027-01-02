import { z } from "zod";
import { ajukanRefund } from "@/lib/db/pesanan";
import { bacaBody, idSah, kunciIdempotensi, skemaVersi, untukPenjual } from "@/lib/db/respons";

const skema = z.object({
  versi: skemaVersi,
  nominal: z.number().int().min(1).max(2_147_483_647),
  alasan: z.string().trim().min(1).max(300),
  dana_diterima: z.number().int().min(1).max(2_147_483_647),
});

export const POST = untukPenjual<{ id: string }>(async (toko, request, { id }) => {
  const kunci = kunciIdempotensi(request);
  const masukan = await bacaBody(request, skema);
  return ajukanRefund(toko.id, idSah(id), masukan, kunci);
});
