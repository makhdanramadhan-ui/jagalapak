import { z } from "zod";
import { bacaBody, jawab } from "@/lib/db/respons";
import { sidikIp, wajibKuota } from "@/lib/db/kuota";
import { daftarkanAkun } from "@/lib/db/toko";

const skema = z.object({ email: z.email().max(200), sandi: z.string().min(8).max(72) });

export function POST(request: Request) {
  return jawab(async () => {
    const { email, sandi } = await bacaBody(request, skema);
    await wajibKuota(`daftar:${sidikIp(request)}`, 10, 3600);
    await daftarkanAkun(email, sandi);
    return { email };
  });
}
