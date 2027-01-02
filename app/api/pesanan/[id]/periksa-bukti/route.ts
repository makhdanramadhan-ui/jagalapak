import { z } from "zod";
import { periksaBukti } from "@/lib/db/pesanan";
import { bacaBody, idSah, kunciIdempotensi, skemaVersi, untukPenjual } from "@/lib/db/respons";

const skema = z.object({
  versi: skemaVersi,
  bukti_id: z.uuid(),
  keputusan: z.enum(["terima", "tolak"]),
  alasan: z.string().trim().min(1).max(300),
});

export const POST = untukPenjual<{ id: string }>(async (toko, request, { id }) => {
  const kunci = kunciIdempotensi(request);
  const masukan = await bacaBody(request, skema);
  return periksaBukti(toko.id, idSah(id), masukan, kunci);
});
