import { z } from "zod";
import { selesaikanTautanTelegram } from "@/lib/db/pembeli";
import { bacaBody, jawab, periksaAsal } from "@/lib/db/respons";

const skema = z.strictObject({
  kode: z.string().trim().min(8).max(64),
});

export function POST(request: Request) {
  return jawab(async () => {
    periksaAsal(request);
    const { kode } = await bacaBody(request, skema);
    return selesaikanTautanTelegram(kode);
  });
}
