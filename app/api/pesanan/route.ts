import { z } from "zod";
import { daftarPesanan } from "@/lib/db/pesanan";
import { periksa, untukPenjual } from "@/lib/db/respons";
import { skemaTanggal } from "@/lib/db/toko";

const skema = z.object({
  status: z
    .enum([
      "menunggu",
      "disetujui",
      "diproses",
      "siap_diambil",
      "siap_dikirim",
      "selesai",
      "ditolak",
      "dibatalkan",
    ])
    .optional(),
  tanggal: skemaTanggal.optional(),
});

export const GET = untukPenjual(async (toko, request) => {
  const { searchParams } = new URL(request.url);
  return daftarPesanan(
    toko.id,
    periksa(skema, {
      status: searchParams.get("status") || undefined,
      tanggal: searchParams.get("tanggal") || undefined,
    }),
  );
});
