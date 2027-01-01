import { kirimUlangNota } from "@/lib/db/pesanan";
import { idSah, kunciIdempotensi, untukPenjual } from "@/lib/db/respons";

export const POST = untukPenjual<{ id: string }>(async (toko, request, { id }) => {
  kunciIdempotensi(request);
  return kirimUlangNota(toko.id, idSah(id));
});
