import { bacaGambarMasuk } from "@/lib/db/gambar";
import { percakapanSesi, simpanPesanMasuk } from "@/lib/db/publik";
import { formulirFoto, jawab, kunciIdempotensi, periksaAsal } from "@/lib/db/respons";
import { mulaiChat } from "@/lib/db/sesi-chat";
import { jawabFoto, PESAN_FOTO } from "@/lib/pesan-masuk";

export const maxDuration = 120;

export function POST(request: Request, { params }: RouteContext<"/api/toko/[slug]/chat/foto">) {
  return jawab(async () => {
    periksaAsal(request);
    const kunci = kunciIdempotensi(request);
    const gambar = await bacaGambarMasuk(await formulirFoto(request));
    const { id, toko_id, kanal, id_kanal } = await mulaiChat((await params).slug, request);
    const sumber = await simpanPesanMasuk(id, PESAN_FOTO, {
      id: `foto:${kunci}`,
      waktu: new Date().toISOString(),
      akun: "web:foto",
    }, true);
    if (sumber) await jawabFoto(id, gambar, sumber);
    return percakapanSesi(toko_id, kanal, id_kanal);
  });
}
