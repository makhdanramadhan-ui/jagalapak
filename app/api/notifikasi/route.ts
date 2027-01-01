import { z } from "zod";
import { bacaBody, untukPenjual } from "@/lib/db/respons";
import { alamatPushSah, hapusLangganan, simpanLangganan } from "@/lib/notifikasi";

const endpoint = z.string().max(1000).refine(alamatPushSah);
const skema = z.object({ endpoint, p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) });

export const POST = untukPenjual(async (toko, request) => {
  await simpanLangganan(toko.id, await bacaBody(request, skema));
  return { nyala: true };
});

export const DELETE = untukPenjual(async (toko, request) => {
  await hapusLangganan(toko.id, (await bacaBody(request, z.object({ endpoint }))).endpoint);
  return { nyala: false };
});
