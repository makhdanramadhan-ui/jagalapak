import { simpanFoto } from "@/lib/db/produk";
import { formulirFoto, idSah, untukPenjual } from "@/lib/db/respons";

export const POST = untukPenjual<{ id: string }>(async (toko, request, { id }) => {
  return simpanFoto(toko.id, idSah(id), await formulirFoto(request));
});
