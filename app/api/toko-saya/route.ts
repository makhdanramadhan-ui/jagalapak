import { bacaBody, untukPenjual } from "@/lib/db/respons";
import { skemaToko, tokoPenjual, ubahToko } from "@/lib/db/toko";

export const GET = untukPenjual(async (toko) => tokoPenjual(toko));
export const PATCH = untukPenjual(async (toko, request) =>
  tokoPenjual(await ubahToko(toko, await bacaBody(request, skemaToko))),
);
