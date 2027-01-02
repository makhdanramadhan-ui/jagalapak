import { NextResponse } from "next/server";
import { ambilTokoSaya, klienPenjual } from "@/lib/db";
import { buatTokenVerifHapus, MASA_VERIF_DETIK, NAMA_COOKIE_VERIF_HAPUS } from "@/lib/db/hapus-toko";
import { tujuanSah, tujuanTokoSah } from "@/lib/db/masuk";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  function arahkan(path: string) {
    const hasil = NextResponse.redirect(origin + path);
    hasil.headers.set("Cache-Control", "private, no-store");
    hasil.headers.set("Referrer-Policy", "no-referrer");
    return hasil;
  }
  const verifikasi = searchParams.get("aksi") === "verif_hapus";
  const gagal = verifikasi ? "/dashboard/toko?hapus=gagal#profil" : "/masuk?gagal=google";
  const kode = searchParams.get("code");
  if (!kode || searchParams.getAll("code").length !== 1 || searchParams.has("error") ||
      searchParams.getAll("aksi").length > 1) return arahkan(gagal);

  try {
    const klien = await klienPenjual();
    const awal = verifikasi ? (await klien.auth.getUser()).data.user?.id : null;
    if (verifikasi && !awal) return arahkan(gagal);
    const { data, error } = await klien.auth.exchangeCodeForSession(kode);
    if (error || !data.session) return arahkan(gagal);
    if (verifikasi) {
      const { data: pengguna, error: galat } = await klien.auth.getUser();
      if (galat || !pengguna.user || pengguna.user.id !== awal) {
        await klien.auth.signOut({ scope: "local" });
        return arahkan("/masuk?gagal=google");
      }
      const hasil = arahkan("/dashboard/toko?hapus=terverifikasi#profil");
      hasil.cookies.set(NAMA_COOKIE_VERIF_HAPUS, buatTokenVerifHapus(pengguna.user.id), {
        httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
        path: "/", maxAge: MASA_VERIF_DETIK,
      });
      return hasil;
    }
    const tujuan = searchParams.get("lanjut");
    const tujuanToko = tujuanTokoSah(tujuan);
    if (tujuanToko) return arahkan(tujuanToko);
    const { nama } = await ambilTokoSaya();
    const jalur = tujuan ? tujuanSah(tujuan) : "/";
    return arahkan(jalur + (nama === null ? "?masuk=google_baru" : "?masuk=google"));
  } catch {
    return arahkan(gagal);
  }
}
