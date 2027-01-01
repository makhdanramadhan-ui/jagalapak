import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buatTokenVerifHapus,
  cekTokenVerifHapus,
  hapusTokoPermanen,
  MASA_VERIF_DETIK,
  penggunaPakaiGoogle,
} from "./hapus-toko";
import type { Toko } from "@/lib/tipe";

vi.mock("server-only", () => ({}));

const tokoContoh = {
  id: "11111111-1111-4111-8111-111111111111",
  pemilik_id: "22222222-2222-4222-8222-222222222222",
  nama: "Kue Uji",
} as Toko;

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://uji.supabase.co");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "kunci-rahasia-uji");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("verifikasi token hapus toko", () => {
  it("menerima token yang sah untuk pengguna yang sama sebelum kedaluwarsa", () => {
    const sekarang = 1_800_000_000_000;
    const token = buatTokenVerifHapus("user-google-1", sekarang);
    expect(cekTokenVerifHapus(token, "user-google-1", sekarang + 60_000)).toBe(true);
    expect(cekTokenVerifHapus(token, "user-lain", sekarang + 60_000)).toBe(false);
    expect(cekTokenVerifHapus(token, "user-google-1", sekarang + (MASA_VERIF_DETIK + 5) * 1000)).toBe(false);
    expect(cekTokenVerifHapus(`${token}x`, "user-google-1", sekarang + 1000)).toBe(false);
  });

  it("membedakan akun Google dan akun demo email", () => {
    expect(penggunaPakaiGoogle({ app_metadata: { provider: "google" }, identities: [] })).toBe(true);
    expect(penggunaPakaiGoogle({ app_metadata: { provider: "email" }, identities: [{ provider: "google" } as never] })).toBe(
      true,
    );
    expect(penggunaPakaiGoogle({ app_metadata: { provider: "email" }, identities: [{ provider: "email" } as never] })).toBe(
      false,
    );
  });
});

describe("hapusTokoPermanen", () => {
  it("menolak penghapusan jika masih ada pesanan aktif", async () => {
    vi.stubGlobal("fetch", async (url: string) => {
      if (String(url).includes("/rest/v1/pesanan")) {
        return new Response(null, { status: 200, headers: { "content-range": "0-0/2" } });
      }
      if (String(url).includes("/rest/v1/refund")) {
        return new Response(null, { status: 200, headers: { "content-range": "*/0" } });
      }
      return Response.json({});
    });

    await expect(hapusTokoPermanen(tokoContoh)).rejects.toMatchObject({ status: 409, code: "status_tidak_sesuai" });
  });

  it("menjalankan RPC hapus toko dan menghapus akun auth jika tidak ada pesanan aktif", async () => {
    const dipanggil: string[] = [];
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (u.includes("/rest/v1/pesanan")) {
        return new Response(null, { status: 200, headers: { "content-range": "*/0" } });
      }
      if (u.includes("/rest/v1/refund")) {
        return new Response(null, { status: 200, headers: { "content-range": "*/0" } });
      }
      if (u.includes("/rest/v1/rpc/hapus_toko_permanen")) {
        dipanggil.push("rpc:hapus_toko_permanen");
        return Response.json({ terhapus: true });
      }
      if (u.includes("/storage/v1/object/list/foto")) {
        return Response.json([]);
      }
      if (u.includes(`/auth/v1/admin/users/${tokoContoh.pemilik_id}`) && init?.method === "DELETE") {
        dipanggil.push("auth:deleteUser");
        return Response.json({});
      }
      return Response.json({});
    });

    await expect(hapusTokoPermanen(tokoContoh)).resolves.toEqual({ terhapus: true });
    expect(dipanggil).toEqual(["rpc:hapus_toko_permanen", "auth:deleteUser"]);
  });
});
