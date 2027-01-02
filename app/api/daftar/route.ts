import { klienPenjual } from "@/lib/db";
import { z } from "zod";
import { bacaBody, jawab, periksaAsal } from "@/lib/db/respons";
import { sidikIp, wajibKuota } from "@/lib/db/kuota";
import { daftarkanAkun } from "@/lib/db/toko";

const skema = z.strictObject({ email: z.email().max(200), sandi: z.string().min(8).max(72) });

export function POST(request: Request) {
  return jawab(async () => {
    periksaAsal(request);
    const { email, sandi } = await bacaBody(request, skema);
    await wajibKuota(`daftar:${sidikIp(request)}`, 10, 3600);
    await daftarkanAkun(email, sandi);
    const { data, error } = await (await klienPenjual()).auth.signInWithPassword({ email, password: sandi });
    if (error || !data.session) throw new Error("Sesi pendaftaran belum tersedia");
    return { email };
  });
}
