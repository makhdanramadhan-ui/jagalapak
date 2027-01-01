import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { tujuanSah } from "@/lib/db/masuk";

export async function proxy(request: NextRequest) {
  let respons = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const kunci = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const jalur = request.nextUrl.pathname;
  const privat = /^\/(dashboard|mulai)(\/|$)/.test(jalur);
  function alihkan(tujuan: string) {
    const hasil = NextResponse.redirect(new URL(tujuan, request.url));
    for (const kue of respons.cookies.getAll()) hasil.cookies.set(kue);
    hasil.headers.set("Cache-Control", "private, no-store");
    return hasil;
  }
  const masuk = "/masuk?lanjut=" + encodeURIComponent(tujuanSah(jalur));
  if (!url || !kunci || !request.cookies.getAll().some((kue) => kue.name.startsWith("sb-"))) {
    return privat ? alihkan(masuk) : respons;
  }

  const klien = createServerClient(url, kunci, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (daftar) => {
        daftar.forEach(({ name, value }) => request.cookies.set(name, value));
        respons = NextResponse.next({ request });
        daftar.forEach(({ name, value, options }) => respons.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await klien.auth.getUser();
  if (privat && !data.user) return alihkan(masuk);
  if (jalur === "/masuk" && data.user) return alihkan(tujuanSah(request.nextUrl.searchParams.get("lanjut")));
  respons.headers.set("Cache-Control", "private, no-store");
  return respons;
}

export const config = { matcher: ["/toko/:path*", "/masuk", "/dashboard/:path*", "/mulai/:path*"] };
