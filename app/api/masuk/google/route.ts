import { NextResponse } from "next/server";
import { ambilTokoSaya, klienPenjual } from "@/lib/db";
import { tujuanSah } from "@/lib/db/masuk";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  function arahkan(path: string) {
    const hasil = NextResponse.redirect(origin + path);
    hasil.headers.set("Cache-Control", "private, no-store");
    hasil.headers.set("Referrer-Policy", "no-referrer");
    return hasil;
  }
  const gagal = "/masuk?gagal=google";
  const kode = searchParams.get("code");
  if (!kode || searchParams.getAll("code").length !== 1 || searchParams.has("error")) return arahkan(gagal);

  try {
    const { data, error } = await (await klienPenjual()).auth.exchangeCodeForSession(kode);
    if (error || !data.session) return arahkan(gagal);
    const { nama } = await ambilTokoSaya();
    return arahkan(nama === null ? "/mulai" : tujuanSah(searchParams.get("lanjut")));
  } catch {
    return arahkan(gagal);
  }
}
