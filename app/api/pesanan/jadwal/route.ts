import { z } from "zod";
import { jadwalPesanan } from "@/lib/db/pesanan";
import { periksa, untukPenjual } from "@/lib/db/respons";
import { skemaTanggal } from "@/lib/db/toko";

const skema = z.object({ dari: skemaTanggal, sampai: skemaTanggal });

export const GET = untukPenjual(async (toko, request) => {
  const { dari, sampai } = periksa(skema, Object.fromEntries(new URL(request.url).searchParams));
  return jadwalPesanan(toko.id, dari, sampai);
});
