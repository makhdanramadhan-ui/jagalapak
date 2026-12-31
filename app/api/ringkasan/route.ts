import { z } from "zod";
import { ringkasanPenjualan } from "@/lib/db/penjualan";
import { periksa, untukPenjual } from "@/lib/db/respons";
import { skemaTanggal } from "@/lib/db/toko";

const BATAS_RENTANG_MS = 366 * 86_400_000;

const skema = z
  .object({ dari: skemaTanggal, sampai: skemaTanggal })
  .refine(({ dari, sampai }) => dari <= sampai && Date.parse(sampai) - Date.parse(dari) <= BATAS_RENTANG_MS);

export const GET = untukPenjual(async (toko, request) => {
  const { searchParams } = new URL(request.url);
  const { dari, sampai } = periksa(skema, { dari: searchParams.get("dari"), sampai: searchParams.get("sampai") });
  return ringkasanPenjualan(toko.id, dari, sampai);
});
