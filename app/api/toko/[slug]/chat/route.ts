import { z } from "zod";
import { percakapanSesi, simpanPesanMasuk } from "@/lib/db/publik";
import { bacaBody, jawab } from "@/lib/db/respons";
import { akhiriPercobaan, bacaChat, mulaiChat } from "@/lib/db/sesi-chat";
import { jawabTeks } from "@/lib/pesan-masuk";

export const maxDuration = 120;

const skema = z.object({ pesan: z.string().trim().min(1).max(1000) });

export function GET(_: Request, { params }: RouteContext<"/api/toko/[slug]/chat">) {
  return jawab(async () => bacaChat((await params).slug));
}

export function DELETE(_: Request, { params }: RouteContext<"/api/toko/[slug]/chat">) {
  return jawab(async () => {
    await akhiriPercobaan((await params).slug);
    return { selesai: true };
  });
}

export function POST(request: Request, { params }: RouteContext<"/api/toko/[slug]/chat">) {
  return jawab(async () => {
    const { pesan } = await bacaBody(request, skema);
    const { id, toko_id, kanal, id_kanal } = await mulaiChat((await params).slug, request);
    await simpanPesanMasuk(id, pesan);
    await jawabTeks(id, pesan);
    return percakapanSesi(toko_id, kanal, id_kanal);
  });
}
