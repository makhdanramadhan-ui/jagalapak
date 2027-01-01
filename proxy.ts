import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { tujuanSah } from "@/lib/db/masuk";

export async function proxy(request: NextRequest) {
  let respons = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const kunci = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !kunci || !request.cookies.getAll().some((kue) => kue.name.startsWith("sb-"))) return respons;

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
  if (request.nextUrl.pathname === "/masuk") {
    const { data } = await klien.auth.getUser();
    if (data.user) {
      const tujuan = tujuanSah(request.nextUrl.searchParams.get("lanjut"));
      const alihkan = NextResponse.redirect(new URL(tujuan, request.url));
      for (const kue of respons.cookies.getAll()) alihkan.cookies.set(kue);
      alihkan.headers.set("Cache-Control", "private, no-store");
      return alihkan;
    }
  } else if (request.nextUrl.pathname.startsWith("/toko/")) {
    await klien.auth.getUser();
  } else {
    await klien.auth.getSession();
  }
  if (respons.cookies.getAll().length) respons.headers.set("Cache-Control", "private, no-store");
  return respons;
}

export const config = { matcher: ["/toko/:path*", "/masuk", "/dashboard/:path*", "/mulai/:path*"] };
