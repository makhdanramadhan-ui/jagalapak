import { z } from "zod";
import { putuskanPembatalan } from "@/lib/db/pesanan";
import { bacaBody, idSah, kunciIdempotensi, skemaVersi, untukPenjual } from "@/lib/db/respons";

const alasan = z.string().trim().min(1).max(300).regex(/\S/);
const skema = z.discriminatedUnion("keputusan", [
  z.object({ versi: skemaVersi, keputusan: z.literal("tolak"), alasan }).strict(),
  z
    .object({
      versi: skemaVersi,
      keputusan: z.literal("jadwal_ulang"),
      alasan,
      tanggal_ambil: z.iso.date(),
      jam_ambil: z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/),
      pesan_persetujuan_id: z.uuid(),
    })
    .strict(),
  z
    .object({
      versi: skemaVersi,
      keputusan: z.literal("batalkan"),
      alasan,
      dana_diterima: z.number().int().min(0),
      nominal_refund: z.number().int().min(0),
    })
    .strict(),
]);

export const POST = untukPenjual<{ id: string }>(async (toko, request, { id }) => {
  const body = await bacaBody(request, skema);
  return putuskanPembatalan(toko.id, idSah(id), body, kunciIdempotensi(request));
});
