import { NextResponse } from "next/server";
import { ambilTokoSaya, klienPenjual } from "@/lib/db";
import { buatTokenVerifHapus, MASA_VERIF_DETIK, NAMA_COOKIE_VERIF_HAPUS } from "@/lib/db/hapus-toko";
import { tujuanSah } from "@/lib/db/masuk";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const kode = searchParams.get("code");
  const aksi = searchParams.get("aksi");
  if (!kode) {
    return NextResponse.redirect(
      aksi === "verif_hapus" ? `${origin}/dashboard/toko?hapus=gagal#profil` : `${origin}/masuk?gagal=google`,
    );
  }

  const klien = await klienPenjual();
  const { error } = await klien.auth.exchangeCodeForSession(kode);
  if (error) {
    console.error("Login Google gagal", error.code);
    return NextResponse.redirect(
      aksi === "verif_hapus" ? `${origin}/dashboard/toko?hapus=gagal#profil` : `${origin}/masuk?gagal=google`,
    );
  }

  if (aksi === "verif_hapus") {
    const { data } = await klien.auth.getUser();
    if (!data.user) return NextResponse.redirect(`${origin}/masuk?gagal=google`);
    const respons = NextResponse.redirect(`${origin}/dashboard/toko?hapus=terverifikasi#profil`);
    respons.cookies.set(NAMA_COOKIE_VERIF_HAPUS, buatTokenVerifHapus(data.user.id), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: MASA_VERIF_DETIK,
    });
    return respons;
  }

  const { nama } = await ambilTokoSaya();
  const jalur = nama === null ? "/mulai" : tujuanSah(searchParams.get("lanjut"));
  const tujuan = new URL(jalur, origin);
  tujuan.searchParams.set("masuk", nama === null ? "google_baru" : "google");
  return NextResponse.redirect(tujuan);
}
