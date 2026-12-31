import { detailPesanan } from "@/lib/db/pesanan";
import { idSah, untukPenjual } from "@/lib/db/respons";

export const GET = untukPenjual<{ id: string }>(async (toko, _, { id }) => detailPesanan(toko.id, idSah(id)));
