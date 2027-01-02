import "server-only";
import { z } from "zod";

const SEGAR_DETIK = 60;
const skemaPengaturan = z.object({ external: z.object({ google: z.boolean() }) });

export async function googleAktif(): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const kunci = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !kunci) return false;
  try {
    const respons = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: kunci },
      next: { revalidate: SEGAR_DETIK },
      signal: AbortSignal.timeout(5000),
    });
    return skemaPengaturan.parse(await respons.json()).external.google;
  } catch {
    console.error("Pengaturan login tidak terbaca");
    return false;
  }
}

const TUJUAN_SAH = /^(\/|\/(mulai|dashboard)(\/[\w-]+)*)$/;
const TUJUAN_TOKO_SAH = /^\/toko\/[a-z0-9-]+(?:\/(?:masuk|pesan|chat|pesanan-saya))?(?:\?[a-zA-Z0-9_=&%-]{1,200})?$/;

export function tujuanSah(tujuan: unknown): string {
  return typeof tujuan === "string" && TUJUAN_SAH.test(tujuan) ? tujuan : "/dashboard";
}

export function tujuanTokoSah(tujuan: unknown): string | null {
  return typeof tujuan === "string" && TUJUAN_TOKO_SAH.test(tujuan) ? tujuan : null;
}
