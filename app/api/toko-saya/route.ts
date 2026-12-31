import { bacaBody, untukPenjual } from "@/lib/db/respons";
import { skemaToko, ubahToko } from "@/lib/db/toko";

export const GET = untukPenjual(async (toko) => toko);
export const PATCH = untukPenjual(async (toko, request) => ubahToko(toko, await bacaBody(request, skemaToko)));
