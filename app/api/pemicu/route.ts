import { after } from "next/server";
import { z } from "zod";
import { hasilWajib } from "@/lib/db/galat";
import { dbServer } from "@/lib/db/klien";
import { batalkanYangTelatBayar, eskalasiBuktiMacet } from "@/lib/db/pesanan";
import { jawab } from "@/lib/db/respons";
import { catatPesanInstagram } from "@/lib/instagram/terima";
import { prosesKiriman } from "@/lib/kiriman";
import { prosesPengingatNotifikasi } from "@/lib/notifikasi";
import { jalankanBalasan } from "@/lib/pesan-masuk";
import type { Toko } from "@/lib/tipe";

export const maxDuration = 120;

async function pemicuSah(request: Request): Promise<boolean> {
  const kunci = z.uuid().safeParse(request.headers.get("x-pemicu"));
  if (!kunci.success) return false;
  return hasilWajib<boolean>(await dbServer().rpc("pemicu_sah", { p_kunci: kunci.data }), "Memeriksa pemicu");
}

async function periksaInstagram(): Promise<void> {
  const toko = hasilWajib<Toko[]>(
    await dbServer().from("toko").select("*").eq("status", "aktif").not("ig_account_id", "is", null).returns<Toko[]>(),
    "Membaca toko Instagram",
  );
  const masuk = await Promise.allSettled(toko.map((t) => catatPesanInstagram(t, t.ig_account_id!)));
  for (const m of masuk) if (m.status === "rejected") console.error("DM gagal diperiksa");
  await jalankanBalasan(masuk.flatMap((m) => (m.status === "fulfilled" ? m.value : [])));
}

export async function POST(request: Request) {
  if (!(await pemicuSah(request))) return new Response(null, { status: 404 });
  return jawab(async () => {
    after(async () => {
      const tugas = await Promise.allSettled([
        prosesKiriman(),
        eskalasiBuktiMacet(),
        batalkanYangTelatBayar(),
        periksaInstagram(),
        prosesPengingatNotifikasi(),
      ]);
      for (const t of tugas) if (t.status === "rejected") console.error("Tugas berkala gagal");
    });
    return { berjalan: true };
  });
}
