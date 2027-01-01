import "server-only";
import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import type { Pelanggan, Toko } from "@/lib/tipe";
import { sidikIp, wajibKuota } from "./kuota";
import { pelangganDari, percakapanSesi, tokoUntukPengunjung } from "./publik";

const UMUR_DETIK = { web: 30 * 24 * 60 * 60, uji: 60 * 60 };

type Sesi = { toko: Toko; kanal: "web" | "uji"; id: string | undefined; kue: string };

async function bacaSesi(slug: string): Promise<Sesi> {
  const { toko, milikSendiri } = await tokoUntukPengunjung(slug);
  const kanal = milikSendiri ? "uji" : "web";
  const kue = `${milikSendiri ? "coba" : "sesi"}_${toko.id}`;
  return { toko, kanal, id: (await cookies()).get(kue)?.value, kue };
}

export async function bacaChat(slug: string) {
  const { toko, kanal, id } = await bacaSesi(slug);
  return id ? percakapanSesi(toko.id, kanal, id) : [];
}

export async function akhiriPercobaan(slug: string): Promise<void> {
  const { kanal, kue } = await bacaSesi(slug);
  if (kanal === "uji") (await cookies()).delete(kue);
}

export async function mulaiChat(slug: string, request: Request): Promise<Pelanggan> {
  const sesi = await bacaSesi(slug);
  await wajibKuota(`chat-ip:${sidikIp(request)}`, 40, 60);
  const id = sesi.id ?? randomUUID();
  if (sesi.kanal === "uji" || !sesi.id) {
    (await cookies()).set(sesi.kue, id, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: UMUR_DETIK[sesi.kanal],
    });
  }
  await wajibKuota(`chat:${sesi.toko.id}:${id}`, 15, 60);
  return pelangganDari(sesi.toko.id, sesi.kanal, id);
}
