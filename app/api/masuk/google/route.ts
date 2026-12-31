import { NextResponse } from "next/server";
import { ambilTokoSaya, klienPenjual } from "@/lib/db";
import { tujuanSah } from "@/lib/db/masuk";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const kode = searchParams.get("code");
  if (!kode) return NextResponse.redirect(`${origin}/masuk?gagal=google`);

  const { error } = await (await klienPenjual()).auth.exchangeCodeForSession(kode);
  if (error) {
    console.error("Login Google gagal", error.code);
    return NextResponse.redirect(`${origin}/masuk?gagal=google`);
  }
  const { nama } = await ambilTokoSaya();
  return NextResponse.redirect(origin + (nama === null ? "/mulai" : tujuanSah(searchParams.get("lanjut"))));
}
