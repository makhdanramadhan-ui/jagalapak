import { createHash } from "node:crypto";
import { z } from "zod";
import { percakapanSesi, simpanPesanWeb } from "@/lib/db/publik";
import { bacaBody, jawab, kunciIdempotensi, periksaAsal } from "@/lib/db/respons";
import { bacaChat, mulaiChat } from "@/lib/db/sesi-chat";
import { jawabTeks } from "@/lib/pesan-masuk";

export const maxDuration = 120;

const skema = z.strictObject({ pesan: z.string().trim().min(1).max(1000) });

export function GET(_: Request, { params }: RouteContext<"/api/toko/[slug]/chat">) {
  return jawab(async () => bacaChat((await params).slug));
}

export function POST(request: Request, { params }: RouteContext<"/api/toko/[slug]/chat">) {
  return jawab(async () => {
    periksaAsal(request);
    const kunci = kunciIdempotensi(request);
    const { pesan } = await bacaBody(request, skema);
    const sidik = createHash("sha256").update(pesan).digest("hex");
    const { id, toko_id, kanal, id_kanal } = await mulaiChat((await params).slug, request);
    const sumber = await simpanPesanWeb(toko_id, id, pesan, {
      kunci,
      sidik,
      akun: "web:chat",
    });
    if (sumber) await jawabTeks(id, pesan);
    return percakapanSesi(toko_id, kanal, id_kanal);
  });
}
