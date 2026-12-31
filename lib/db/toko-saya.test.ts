import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ambilTokoSaya } from "@/lib/db";

const kue = vi.hoisted(() => ({ daftar: [] as { name: string; value: string }[] }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => kue.daftar, set: vi.fn() }) }));

const ambil = vi.fn<typeof fetch>();

function masuk() {
  const sesi = {
    access_token: "token-uji",
    refresh_token: "segar",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: { id: "akun-palsu-di-cookie" },
  };
  kue.daftar = [{ name: "sb-contoh-auth-token", value: `base64-${Buffer.from(JSON.stringify(sesi)).toString("base64url")}` }];
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://contoh.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "publik-uji");
  vi.stubGlobal("fetch", ambil);
});

afterEach(() => {
  kue.daftar = [];
  ambil.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("menolak pengunjung tanpa login", async () => {
  await expect(ambilTokoSaya()).rejects.toMatchObject({ code: "belum_login" });
  expect(ambil).not.toHaveBeenCalled();
});

it("menolak sesi yang ditolak Supabase", async () => {
  masuk();
  ambil.mockResolvedValue(Response.json({ code: 403, error_code: "bad_jwt", msg: "invalid" }, { status: 403 }));
  await expect(ambilTokoSaya()).rejects.toMatchObject({ code: "belum_login" });
});

it("memilih toko dari akun yang disahkan Supabase, bukan dari isi cookie", async () => {
  masuk();
  ambil.mockImplementation(async (alamat) =>
    String(alamat).includes("/auth/v1/user") ? Response.json({ id: "akun-asli" }) : Response.json({ id: "toko-asli" }),
  );
  expect(await ambilTokoSaya()).toEqual({ id: "toko-asli" });
  const baca = ambil.mock.calls.map(([alamat]) => String(alamat)).find((alamat) => alamat.includes("/rest/v1/toko"));
  expect(baca).toContain("pemilik_id=eq.akun-asli");
});

it("tidak menganggap gangguan Supabase sebagai belum login", async () => {
  masuk();
  ambil.mockResolvedValue(new Response("", { status: 503 }));
  await expect(ambilTokoSaya()).rejects.not.toHaveProperty("code");
});
