import { bacaGambarMasuk } from "@/lib/db/gambar";
import { percakapanSesi, simpanPesanMasuk } from "@/lib/db/publik";
import { jawab } from "@/lib/db/respons";
import { mulaiChat } from "@/lib/db/sesi-chat";
import { jawabFoto, PESAN_FOTO } from "@/lib/pesan-masuk";

export const maxDuration = 120;

export function POST(request: Request, { params }: RouteContext<"/api/toko/[slug]/chat/foto">) {
  return jawab(async () => {
    const isian = await request.formData().catch(() => null);
    const gambar = await bacaGambarMasuk(isian?.get("foto"));
    const { id, toko_id, kanal, id_kanal } = await mulaiChat((await params).slug, request);
    const sumber = await simpanPesanMasuk(id, PESAN_FOTO, undefined, true);
    if (sumber) await jawabFoto(id, gambar, sumber);
    return percakapanSesi(toko_id, kanal, id_kanal);
  });
}
