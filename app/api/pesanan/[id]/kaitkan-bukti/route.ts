import { z } from "zod";
import { kaitkanBukti } from "@/lib/db/pesanan";
import { bacaBody, idSah, kunciIdempotensi, skemaVersi, untukPenjual } from "@/lib/db/respons";

const skema = z.object({
  versi: skemaVersi,
  pesan_id: z.uuid(),
  keputusan: z.enum(["kaitkan", "keluarkan"]),
  alasan: z.string().trim().min(1).max(300),
});

export const POST = untukPenjual<{ id: string }>(async (toko, request, { id }) => {
  const kunci = kunciIdempotensi(request);
  const masukan = await bacaBody(request, skema);
  return kaitkanBukti(toko.id, idSah(id), masukan, kunci);
});
