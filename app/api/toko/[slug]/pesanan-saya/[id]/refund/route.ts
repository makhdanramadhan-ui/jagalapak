import { z } from "zod";
import { ajukanRefundPembeli, wajibAkunPembeli } from "@/lib/db/pembeli";
import { tokoUntukPengunjung } from "@/lib/db/publik";
import { bacaBody, idSah, jawab, periksaAsal } from "@/lib/db/respons";

const skema = z.strictObject({
  alasan: z.string().trim().min(5, "Tuliskan alasan pengajuan refund minimal 5 karakter.").max(300),
});

export function POST(request: Request, { params }: RouteContext<"/api/toko/[slug]/pesanan-saya/[id]/refund">) {
  return jawab(async () => {
    periksaAsal(request);
    const { slug, id } = await params;
    const [{ toko }, akun, { alasan }] = await Promise.all([
      tokoUntukPengunjung(slug),
      wajibAkunPembeli(),
      bacaBody(request, skema),
    ]);
    return ajukanRefundPembeli(toko, akun, idSah(id), alasan);
  });
}
