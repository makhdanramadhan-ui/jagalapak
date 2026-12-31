import { setujuiPesanan } from "@/lib/db/pesanan";
import { idSah, untukPenjual } from "@/lib/db/respons";

export const POST = untukPenjual<{ id: string }>(async (toko, _, { id }) => setujuiPesanan(toko.id, idSah(id)));
