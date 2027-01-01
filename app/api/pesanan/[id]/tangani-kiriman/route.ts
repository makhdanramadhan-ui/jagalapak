import { z } from "zod";
import { bacaBody, idSah, kunciIdempotensi, skemaVersi, untukPenjual } from "@/lib/db/respons";
import { rpcV2 } from "@/lib/db/v2";
import { detailPesanan } from "@/lib/db/pesanan";

export const POST = untukPenjual<{ id: string }>(async (toko, request, { id }) => {
  const body = await bacaBody(request, z.object({
    versi: skemaVersi, aksi: z.enum(["konfirmasi_tidak_terkirim", "batalkan"]),
  }));
  await rpcV2("tangani_kiriman_v2", {
    p_toko: toko.id, p_id: idSah(id), p_versi: body.versi, p_aksi: body.aksi, p_kunci: kunciIdempotensi(request),
  }, "Menangani kegagalan kiriman");
  return detailPesanan(toko.id, id);
});
