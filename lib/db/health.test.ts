import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/health/route";

const url = "https://contoh.supabase.co";
const ambil = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", url);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "publik-uji");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "server-uji");
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubGlobal("fetch", ambil);
  ambil.mockImplementation(async (alamat) =>
    String(alamat).endsWith("/auth/v1/settings")
      ? Response.json({ disable_signup: false })
      : Response.json({ swagger: "2.0", paths: {} }),
  );
});

afterEach(() => {
  ambil.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function pastikanGagal() {
  const hasil = await GET();
  expect(hasil.status).toBe(503);
  expect(hasil.headers.get("cache-control")).toBe("no-store");
  expect(await hasil.json()).toEqual({
    error: {
      code: "supabase_tidak_tersedia",
      message: "Koneksi ke Supabase belum bisa dipastikan. Coba lagi nanti.",
    },
  });
}

it("memeriksa Auth dan Data API dengan kunci masing-masing tanpa mengirim isi respons ke klien", async () => {
  const hasil = await GET();
  expect(hasil.status).toBe(200);
  expect(hasil.headers.get("cache-control")).toBe("no-store");
  expect(await hasil.json()).toEqual({
    data: { status: "ok", supabase: "connected", environment: "production" },
  });
  const opsi = { cache: "no-store", redirect: "error", signal: expect.any(AbortSignal) };
  expect(ambil).toHaveBeenCalledWith(url + "/auth/v1/settings", { ...opsi, headers: { apikey: "publik-uji" } });
  expect(ambil).toHaveBeenCalledWith(url + "/rest/v1/", { ...opsi, headers: { apikey: "server-uji" } });
});

it("membedakan build lokal dari Vercel dan memeriksa ulang tiap permintaan", async () => {
  vi.stubEnv("VERCEL_ENV", undefined);
  expect((await (await GET()).json()).data.environment).toBe("local");
  ambil.mockResolvedValueOnce(new Response(null, { status: 401 }));
  await pastikanGagal();
  expect(ambil).toHaveBeenCalledTimes(4);
});

it.each([
  ["NEXT_PUBLIC_SUPABASE_URL", "https://contoh.supabase.co.example.com"],
  ["NEXT_PUBLIC_SUPABASE_ANON_KEY", ""],
  ["SUPABASE_SERVICE_ROLE_KEY", ""],
  ["NEXT_PUBLIC_SUPABASE_ANON_KEY", "server-uji"],
])("tidak mengirim kunci saat konfigurasi %s salah", async (nama, nilai) => {
  vi.stubEnv(nama, nilai);
  await pastikanGagal();
  expect(ambil).not.toHaveBeenCalled();
});

it("menolak kegagalan Data API meskipun Auth berhasil", async () => {
  ambil.mockResolvedValueOnce(Response.json({ disable_signup: false }))
    .mockResolvedValueOnce(Response.json({ message: "server-uji" }, { status: 401 }));
  await pastikanGagal();
});

it("membatasi Supabase Docker pada port dev yang tepat di luar Vercel", async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  await pastikanGagal();
  vi.stubEnv("VERCEL_ENV", undefined);
  vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54322");
  await pastikanGagal();
  expect(ambil).not.toHaveBeenCalled();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  expect((await GET()).status).toBe(200);
});

it("menolak HTTP 200 jika dokumen Data API tidak sesuai", async () => {
  ambil.mockResolvedValueOnce(Response.json({ disable_signup: true })).mockResolvedValueOnce(Response.json({}));
  await pastikanGagal();
});

it("tidak membocorkan detail galat jaringan saat waktu habis", async () => {
  ambil.mockRejectedValueOnce(new DOMException("server-uji", "TimeoutError"));
  await pastikanGagal();
});
