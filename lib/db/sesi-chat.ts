import "server-only";
import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import type { Pelanggan, Toko } from "@/lib/tipe";
import { wajibKuota, sidikIp } from "./kuota";
import { akunPembeliSaya, pelangganWebPembeli, wajibAkunPembeli } from "./pembeli";
import { pelangganDari, percakapanSesi, tokoUntukPengunjung } from "./publik";

const UMUR_UJI_DETIK = 60 * 60;

type SesiUji = { toko: Toko; id: string | undefined; kue: string };

async function bacaSesiUji(toko: Toko): Promise<SesiUji> {
  const kue = `coba_${toko.id}`;
  return { toko, id: z.uuidv4().safeParse((await cookies()).get(kue)?.value).data, kue };
}

export async function bacaChat(slug: string) {
  const { toko, milikSendiri } = await tokoUntukPengunjung(slug);
  if (milikSendiri) {
    const sesi = await bacaSesiUji(toko);
    return sesi.id ? percakapanSesi(toko.id, "uji", sesi.id) : [];
  }
  const { akun } = await akunPembeliSaya();
  if (!akun) return [];
  return percakapanSesi(toko.id, "web", akun.user_id);
}

export async function mulaiChat(slug: string, request: Request): Promise<Pelanggan> {
  const { toko, milikSendiri } = await tokoUntukPengunjung(slug);
  await wajibKuota(`chat-ip:${sidikIp(request)}`, 40, 60);

  if (milikSendiri) {
    const sesi = await bacaSesiUji(toko);
    const id = sesi.id ?? randomUUID();
    (await cookies()).set(sesi.kue, id, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: UMUR_UJI_DETIK,
    });
    await wajibKuota(`chat:${toko.id}:${id}`, 15, 60);
    return pelangganDari(toko.id, "uji", id);
  }

  const akun = await wajibAkunPembeli();
  await wajibKuota(`chat:${toko.id}:${akun.user_id}`, 15, 60);
  return pelangganWebPembeli(toko.id, akun);
}
