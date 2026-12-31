import "server-only";
import { createServerClient } from "@supabase/ssr";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { Toko } from "@/lib/tipe";

export class BelumLogin extends Error {
  constructor() {
    super("Masuk dulu ya, Kak, supaya bisa melanjutkan.");
    this.name = "BelumLogin";
  }
}

async function klienPenjual() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const kunci = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !kunci) throw new Error("NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY belum diisi");
  const kue = await cookies();
  return createServerClient(url, kunci, {
    cookies: {
      getAll: () => kue.getAll(),
      setAll: (daftar) => daftar.forEach(({ name, value, options }) => kue.set(name, value, options)),
    },
  });
}

export async function ambilTokoSaya(): Promise<Toko> {
  const klien = await klienPenjual();
  const { data, error } = await klien.auth.getUser();
  if (error && isAuthRetryableFetchError(error)) throw new Error(`Memeriksa login: ${error.message}`);
  if (error) throw new BelumLogin();

  const toko = await klien.from("toko").select("*").eq("pemilik_id", data.user.id).single<Toko>();
  if (toko.error) throw new Error(`Membaca toko penjual: ${toko.error.message}`);
  return toko.data;
}
