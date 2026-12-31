import { simpanFoto } from "@/lib/db/produk";
import { idSah, untukPenjual } from "@/lib/db/respons";

export const POST = untukPenjual<{ id: string }>(async (toko, request, { id }) => {
  const isian = await request.formData().catch(() => null);
  return simpanFoto(toko.id, idSah(id), isian?.get("foto"));
});
