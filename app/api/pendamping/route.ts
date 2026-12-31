import { z } from "zod";
import { bacaPendampingan, BATAS_PANJANG_PESAN, kirimKePendamping, TerlaluSering } from "@/lib/agen";
import { kantorToko } from "@/lib/db/kantor";
import { GalatApi } from "@/lib/db/galat";
import { bacaBody, untukPenjual } from "@/lib/db/respons";

const skema = z.object({ pesan: z.string().trim().min(1).max(BATAS_PANJANG_PESAN) });

export const maxDuration = 120;

export const GET = untukPenjual((toko) => bacaPendampingan(toko.id));

export const POST = untukPenjual(async (toko, request) => {
  const { pesan } = await bacaBody(request, skema);
  try {
    return await kirimKePendamping({ tokoId: toko.id, pesan, kantor: kantorToko(toko.id) });
  } catch (galat) {
    throw galat instanceof TerlaluSering ? new GalatApi("terlalu_sering") : galat;
  }
});
