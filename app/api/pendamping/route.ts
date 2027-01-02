import { z } from "zod";
import {
  bacaPendampingan,
  BATAS_PANJANG_PESAN,
  GalatAlat,
  kirimKePendamping,
  mundurKeLangkah,
  TerlaluSering,
  ulangPendampingan,
} from "@/lib/agen";
import { kantorToko } from "@/lib/db/kantor";
import { GalatApi } from "@/lib/db/galat";
import { bacaBody, untukPenjual } from "@/lib/db/respons";

const skemaLangkahEnum = z.enum(["nama", "produk", "foto", "jadwal", "bayar", "aturan", "coba"]);
const skema = z.object({
  pesan: z.string().trim().min(1).max(BATAS_PANJANG_PESAN),
  fokusLangkah: skemaLangkahEnum.nullish(),
});
const skemaLangkah = z.object({
  langkah: skemaLangkahEnum,
});

export const maxDuration = 120;

export const GET = untukPenjual((toko) => bacaPendampingan(toko.id));

export const DELETE = untukPenjual(async (toko) => {
  try {
    return await ulangPendampingan(toko.id);
  } catch (galat) {
    if (galat instanceof GalatAlat) throw new GalatApi("masukan_tidak_valid", galat.message);
    throw galat;
  }
});

export const PATCH = untukPenjual(async (toko, request) => {
  const { langkah } = await bacaBody(request, skemaLangkah);
  try {
    return await mundurKeLangkah(toko.id, langkah);
  } catch (galat) {
    if (galat instanceof GalatAlat) throw new GalatApi("masukan_tidak_valid", galat.message);
    throw galat;
  }
});

export const POST = untukPenjual(async (toko, request) => {
  const { pesan, fokusLangkah } = await bacaBody(request, skema);
  try {
    return await kirimKePendamping({ tokoId: toko.id, pesan, fokusLangkah, kantor: kantorToko(toko.id) });
  } catch (galat) {
    throw galat instanceof TerlaluSering ? new GalatApi("kuota_habis") : galat;
  }
});
