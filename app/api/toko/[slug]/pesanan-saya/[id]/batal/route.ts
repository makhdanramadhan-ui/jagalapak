import { z } from "zod";
import { batalkanPesananPembeli, wajibAkunPembeli } from "@/lib/db/pembeli";
import { tokoUntukPengunjung } from "@/lib/db/publik";
import { bacaBody, idSah, jawab, periksaAsal } from "@/lib/db/respons";

const skema = z.strictObject({
  alasan: z.string().trim().max(300).optional().default(""),
});

export function POST(request: Request, { params }: RouteContext<"/api/toko/[slug]/pesanan-saya/[id]/batal">) {
  return jawab(async () => {
    periksaAsal(request);
    const { slug, id } = await params;
    const [{ toko }, akun, { alasan }] = await Promise.all([
      tokoUntukPengunjung(slug),
      wajibAkunPembeli(),
      bacaBody(request, skema),
    ]);
    return batalkanPesananPembeli(toko, akun, idSah(id), alasan);
  });
}
