import { createHash } from "node:crypto";
import { bacaGambarMasuk } from "@/lib/db/gambar";
import { percakapanSesi, simpanPesanWeb } from "@/lib/db/publik";
import { formulirFoto, jawab, kunciIdempotensi, periksaAsal } from "@/lib/db/respons";
import { mulaiChat } from "@/lib/db/sesi-chat";
import { jawabFoto, PESAN_FOTO } from "@/lib/pesan-masuk";

export const maxDuration = 120;

export function POST(request: Request, { params }: RouteContext<"/api/toko/[slug]/chat/foto">) {
  return jawab(async () => {
    periksaAsal(request);
    const kunci = kunciIdempotensi(request);
    const gambar = await bacaGambarMasuk(await formulirFoto(request));
    const sidik = createHash("sha256").update(gambar.isi).digest("hex");
    const { id, toko_id, kanal, id_kanal } = await mulaiChat((await params).slug, request);
    const sumber = await simpanPesanWeb(toko_id, id, PESAN_FOTO, {
      kunci,
      sidik,
      akun: "web:foto",
      fotoMasuk: true,
    });
    if (sumber) await jawabFoto(id, gambar, sumber);
    return percakapanSesi(toko_id, kanal, id_kanal);
  });
}
