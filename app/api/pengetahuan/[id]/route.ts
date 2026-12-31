import { idSah, untukPenjual } from "@/lib/db/respons";
import { hapusPengetahuan } from "@/lib/db/toko";

export const DELETE = untukPenjual<{ id: string }>(async (toko, _, { id }) => hapusPengetahuan(toko.id, idSah(id)));
