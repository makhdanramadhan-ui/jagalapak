import { hapusProduk, skemaProduk, ubahProduk } from "@/lib/db/produk";
import { bacaBody, idSah, untukPenjual } from "@/lib/db/respons";

export const PATCH = untukPenjual<{ id: string }>(async (toko, request, { id }) =>
  ubahProduk(toko.id, idSah(id), await bacaBody(request, skemaProduk)),
);
export const DELETE = untukPenjual<{ id: string }>(async (toko, request, { id }) => {
  const permanen = new URL(request.url).searchParams.get("permanen") === "true";
  if (permanen) return hapusProduk(toko.id, idSah(id));
  return ubahProduk(toko.id, idSah(id), { aktif: false });
});
