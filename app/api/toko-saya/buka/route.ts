import { untukPenjual } from "@/lib/db/respons";
import { bukaToko, tokoPenjual } from "@/lib/db/toko";

export const POST = untukPenjual(async (toko) => tokoPenjual(await bukaToko(toko)));
