import { z } from "zod";
import { balasPelanggan } from "@/lib/db/percakapan";
import { bacaBody, idSah, kunciIdempotensi, untukPenjual } from "@/lib/db/respons";

const skema = z.object({ isi: z.string().trim().min(1).max(1000) });

export const POST = untukPenjual<{ pelangganId: string }>(async (toko, request, { pelangganId }) => {
  const kunci = kunciIdempotensi(request);
  const { isi } = await bacaBody(request, skema);
  return balasPelanggan(toko.id, idSah(pelangganId), isi, kunci);
});
