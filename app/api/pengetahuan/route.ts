import { bacaBody, untukPenjual } from "@/lib/db/respons";
import { daftarPengetahuan, simpanPengetahuan, skemaPengetahuan } from "@/lib/db/toko";

export const GET = untukPenjual((toko) => daftarPengetahuan(toko.id));
export const PUT = untukPenjual(async (toko, request) =>
  simpanPengetahuan(toko.id, await bacaBody(request, skemaPengetahuan)),
);
