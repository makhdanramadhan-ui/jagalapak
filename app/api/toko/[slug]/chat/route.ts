import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import { jalankanAgen } from "@/lib/agen";
import { sidikIp, wajibKuota } from "@/lib/db/kuota";
import { pelangganDari, percakapanSesi, simpanPesanMasuk, tokoUntukPengunjung } from "@/lib/db/publik";
import { bacaBody, jawab } from "@/lib/db/respons";
import { kirimPesan } from "@/lib/whatsapp";

export const maxDuration = 120;

const SEBULAN_DETIK = 30 * 24 * 60 * 60;
const skema = z.object({ pesan: z.string().trim().min(1).max(1000) });

async function sesiChat(slug: string) {
  const { toko, milikSendiri } = await tokoUntukPengunjung(slug);
  if (milikSendiri) return { toko, kanal: "uji" as const, sesi: toko.pemilik_id };
  const nama = `sesi_${toko.id}`;
  const kue = await cookies();
  return { toko, kanal: "web" as const, sesi: kue.get(nama)?.value, nama };
}

export function GET(_: Request, { params }: RouteContext<"/api/toko/[slug]/chat">) {
  return jawab(async () => {
    const { toko, kanal, sesi } = await sesiChat((await params).slug);
    return sesi ? percakapanSesi(toko.id, kanal, sesi) : [];
  });
}

export function POST(request: Request, { params }: RouteContext<"/api/toko/[slug]/chat">) {
  return jawab(async () => {
    const { pesan } = await bacaBody(request, skema);
    const { toko, kanal, sesi: sesiLama, nama } = await sesiChat((await params).slug);
    await wajibKuota(`chat-ip:${sidikIp(request)}`, 40, 60);
    const sesi = sesiLama ?? randomUUID();
    if (nama && !sesiLama) {
      (await cookies()).set(nama, sesi, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: SEBULAN_DETIK,
      });
    }
    await wajibKuota(`chat:${toko.id}:${sesi}`, 15, 60);

    const pelanggan = await pelangganDari(toko.id, kanal, sesi);
    await simpanPesanMasuk(pelanggan.id, pesan);
    const { balasan } = await jalankanAgen({ pelangganId: pelanggan.id, pesan });
    if (balasan) await kirimPesan({ pelangganId: pelanggan.id, isi: balasan });
    return percakapanSesi(toko.id, kanal, sesi);
  });
}
