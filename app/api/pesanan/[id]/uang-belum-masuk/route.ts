import { tandaiUangBelumMasuk } from "@/lib/db/pesanan";
import { idSah, untukPenjual } from "@/lib/db/respons";

export const POST = untukPenjual<{ id: string }>(async (toko, _, { id }) => tandaiUangBelumMasuk(toko.id, idSah(id)));
