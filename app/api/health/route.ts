import { z } from "zod";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };
const skemaAuth = z.object({ disable_signup: z.boolean() });
const skemaData = z.object({
  paths: z.object({}),
  swagger: z.string().optional(),
  openapi: z.string().optional(),
}).refine((data) => data.swagger || data.openapi);

function gagal() {
  return Response.json(
    { error: { code: "supabase_tidak_tersedia", message: "Koneksi ke Supabase belum bisa dipastikan. Coba lagi nanti." } },
    { status: 503, headers },
  );
}

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, "");
  const publik = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const server = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const lokal = !process.env.VERCEL && !process.env.VERCEL_ENV && url === "http://127.0.0.1:54321";
  if (!url || !(lokal || /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)) || !publik || !server || publik === server) {
    return gagal();
  }

  const signal = AbortSignal.timeout(5_000);
  async function periksa(jalur: string, apikey: string, skema: z.ZodType) {
    const respons = await fetch(url + jalur, {
      headers: { apikey },
      cache: "no-store",
      redirect: "error",
      signal,
    });
    return respons.ok && skema.safeParse(await respons.json()).success;
  }

  try {
    // Dokumen OpenAPI bisa dibaca sebelum tabel aplikasi dibuat.
    const [auth, data] = await Promise.all([
      periksa("/auth/v1/settings", publik, skemaAuth),
      periksa("/rest/v1/", server, skemaData),
    ]);
    if (!auth || !data) return gagal();
  } catch {
    return gagal();
  }

  const environment = process.env.VERCEL_ENV ?? "local";
  return Response.json({ data: { status: "ok", supabase: "connected", environment } }, { headers });
}
