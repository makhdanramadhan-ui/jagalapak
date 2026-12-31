import { bacaBody, periksa, untukPenjual } from "@/lib/db/respons";
import {
  daftarTanggalTutup,
  hapusTanggalTutup,
  simpanTanggalTutup,
  skemaTanggal,
  skemaTanggalTutup,
} from "@/lib/db/toko";

export const GET = untukPenjual((toko) => daftarTanggalTutup(toko.id));
export const POST = untukPenjual(async (toko, request) =>
  simpanTanggalTutup(toko.id, await bacaBody(request, skemaTanggalTutup)),
);
export const DELETE = untukPenjual(async (toko, request) =>
  hapusTanggalTutup(toko.id, periksa(skemaTanggal, new URL(request.url).searchParams.get("tanggal"))),
);
