import { z } from "zod";
import { percakapanSesi, simpanPesanMasuk } from "@/lib/db/publik";
import { bacaBody, jawab, periksaAsal } from "@/lib/db/respons";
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
    const { pesan } = await bacaBody(request, skema);
    const { id, toko_id, kanal, id_kanal } = await mulaiChat((await params).slug, request);
    await simpanPesanMasuk(id, pesan);
    await jawabTeks(id, pesan);
    return percakapanSesi(toko_id, kanal, id_kanal);
  });
}
