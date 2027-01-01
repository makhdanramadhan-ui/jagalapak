import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { proxy } from "@/proxy";

vi.mock("server-only", () => ({}));

function buka(path: string, sisa: number) {
  const sesi = { access_token: "lama", refresh_token: "segar", expires_at: Math.floor(Date.now() / 1000) + sisa };
  const cookie = `sb-uji-auth-token=base64-${Buffer.from(JSON.stringify(sesi)).toString("base64url")}`;
  return proxy(new NextRequest(`https://toko.test${path}`, { headers: { cookie } }));
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://uji.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "uji");
  vi.stubGlobal("fetch", async (url: string) => String(url).includes("/token?")
    ? Response.json({ access_token: "baru", refresh_token: "baru-juga", expires_in: 3600, user: { id: "owner" } })
    : Response.json({ id: "owner" }));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("melanjutkan sesi ke halaman tujuan tanpa menampilkan form", async () => {
  const hasil = await buka("/masuk?lanjut=/dashboard/kue", 3600);
  expect(hasil.headers.get("location")).toBe("https://toko.test/dashboard/kue");
});

it.each(["/dashboard/kue", "/mulai", "/masuk?lanjut=//asing.test"])("menyimpan sesi baru di %s", async (path) => {
  const hasil = await buka(path, -10);
  const kue = hasil.cookies.get("sb-uji-auth-token");
  expect(kue?.maxAge).toBeGreaterThan(0);
  expect(Buffer.from(kue!.value.slice(7), "base64url").toString()).toContain("baru-juga");
  if (path.startsWith("/masuk")) expect(hasil.headers.get("location")).toBe("https://toko.test/dashboard");
});

it("tetap menampilkan form jika sesi dicabut", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ message: "invalid token" }, { status: 401 }));
  expect((await buka("/masuk", 3600)).headers.has("location")).toBe(false);
});
