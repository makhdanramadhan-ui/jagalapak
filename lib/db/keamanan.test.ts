import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
import { z } from "zod";
import { proxy } from "@/proxy";
import { GET as google } from "@/app/api/masuk/google/route";
import { GalatApi } from "./galat";
import { bacaGambarMasuk } from "./gambar";
import { bacaBody, formulirFoto, jawab, untukPenjual } from "./respons";

vi.mock("server-only", () => ({}));
const { ambilTokoSaya, tukar, getUser, signOut } = vi.hoisted(() => ({
  ambilTokoSaya: vi.fn(), tukar: vi.fn(), getUser: vi.fn(), signOut: vi.fn(),
}));
vi.mock("@/lib/db", () => ({
  ambilTokoSaya,
  klienPenjual: async () => ({ auth: { exchangeCodeForSession: tukar, getUser, signOut } }),
}));
afterEach(() => { vi.resetAllMocks(); vi.unstubAllEnvs(); });
const asal = "https://toko.test";
const masuk = (params: string) => google(new Request(asal + "/api/masuk/google?" + params));
const route = untukPenjual(async (toko, req) => {
  const isi = await bacaBody(req, z.object({ nama: z.string() }));
  return { nama: isi.nama, id: toko.id };
});
const post = (origin?: string, isi: object = { nama: "Toko" }) =>
  route(new Request(asal, { method: "POST", headers: origin ? {origin} : {}, body: JSON.stringify(isi) }),
    { params: Promise.resolve({}) });

it.each([undefined, "null", "https://asing.test"])("tolak asal %s sebelum akses penjual", async origin => {
  expect((await post(origin)).status).toBe(403);
  expect(ambilTokoSaya).not.toHaveBeenCalled();
});

it("toko hanya berasal dari server, isian ekstra ditolak", async () => {
  ambilTokoSaya.mockResolvedValue({ id: "sah" });
  expect((await post(asal,{nama:"Toko",toko_id:"asing"})).status).toBe(400);
  expect(await (await post(asal)).json()).toEqual({data:{nama:"Toko",id:"sah"}});
  ambilTokoSaya.mockRejectedValue(new GalatApi("belum_login"));
  expect((await post(asal)).status).toBe(401);
});

it("kuota memakai durasi jendela dan jawaban privat", async () => {
  const res = await jawab(async () => { throw new GalatApi("kuota_habis", undefined, 600); });
  expect(res.status).toBe(429);
  expect(res.headers.get("Retry-After")).toBe("600");
  expect(res.headers.get("Cache-Control")).toContain("no-store");
  expect((await res.json()).error.code).toBe("kuota_habis");
});

it("foto berlebih, format palsu dan formulir ganda", async () => {
  await expect(bacaGambarMasuk(new Blob([new Uint8Array(4194305)]))).rejects.toMatchObject({status:413});
  await expect(bacaGambarMasuk(new Blob(["html"],{type:"image/png"}))).rejects.toMatchObject({status:415});
  const form = new FormData();
  form.append("foto","a"); form.append("foto","b");
  await expect(formulirFoto(new Request(asal,{method:"POST",body:form}))).rejects.toMatchObject({status:400});
});

it("login ulang diwajibkan untuk klik notifikasi tanpa sesi", async () => {
  const hasil = await proxy(new NextRequest(asal+"/dashboard/notifikasi"));
  expect(hasil.headers.get("location")).toBe(asal+"/masuk?lanjut=%2Fdashboard%2Fnotifikasi");
});

it("callback hanya menerima satu kode dan sesi yang berhasil ditukar", async () => {
  const gagal=asal+"/masuk?gagal=google";
  expect((await masuk("code=x&code=y")).headers.get("location")).toBe(gagal);
  expect(tukar).not.toHaveBeenCalled();
  tukar.mockResolvedValueOnce({error:{}}).mockResolvedValue({data:{session:{}}});
  expect((await masuk("code=x")).headers.get("location")).toBe(gagal);
  ambilTokoSaya.mockResolvedValueOnce({nama:null}).mockResolvedValue({nama:"Toko"});
  expect((await masuk("code=x")).headers.get("location")).toBe(asal+"/mulai?masuk=google_baru");
  expect((await masuk("code=x&lanjut=//asing.test")).headers.get("location")).toBe(asal+"/dashboard?masuk=google");
  const hasil=await masuk("code=x&lanjut=/dashboard/notifikasi");
  expect(hasil.headers.get("location")).toBe(asal+"/dashboard/notifikasi?masuk=google");
  expect(hasil.headers.get("referrer-policy")).toBe("no-referrer");
});

it("verifikasi hapus hanya untuk pemilik semula, tanpa menyimpan respons di cache", async () => {
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "uji");
  getUser.mockResolvedValue({ data: { user: { id: "pemilik" } } });
  tukar.mockResolvedValue({ data: { session: {} } });
  const hasil = await masuk("code=x&aksi=verif_hapus");
  expect(hasil.headers.get("location")).toBe(asal + "/dashboard/toko?hapus=terverifikasi#profil");
  expect(hasil.headers.get("set-cookie")).toContain("HttpOnly");
  expect(hasil.headers.get("cache-control")).toContain("no-store");
});

it("menolak verifikasi hapus jika akun Google berganti", async () => {
  getUser.mockResolvedValueOnce({ data: { user: { id: "awal" } } })
    .mockResolvedValueOnce({ data: { user: { id: "lain" } } });
  tukar.mockResolvedValue({ data: { session: {} } });
  const hasil = await masuk("code=x&aksi=verif_hapus");
  expect(signOut).toHaveBeenCalledWith({ scope: "local" });
  expect(hasil.headers.get("set-cookie")).toBeNull();
  expect(hasil.headers.get("location")).toBe(asal + "/masuk?gagal=google");
});
