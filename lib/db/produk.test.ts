import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { penyimpananSupabase } from "@/lib/agen/penyimpanan-supabase";
import { kantorToko } from "./kantor";
import { buatProduk, hapusProduk, skemaProdukBaru, ubahProduk } from "./produk";

vi.mock("server-only", () => ({}));
vi.mock("./kuota", () => ({ wajibKuota: vi.fn() }));

const produk = skemaProdukBaru.parse({ nama: "Avanza", harga: 50000, cara_jual: "siap" });
const tulis = vi.fn();
const model = vi.fn();

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://uji.supabase.co");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "uji");
  vi.stubEnv("GEMINI_API_KEY", "uji");
  vi.stubEnv("GEMINI_MODEL", "uji");
  model.mockReturnValue("TOLAK");
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (String(url).endsWith("/chat/completions")) {
      const data = JSON.parse(init.body as string);
      return Response.json({ choices: [{ message: { content: model(JSON.parse(data.messages[1].content)) } }] });
    }
    if (init.method === "GET") return Response.json([{ nama: "Bolu", deskripsi: "Pandan" }]);
    const isi = JSON.parse(init.body as string);
    tulis(isi);
    return Response.json({ ...produk, ...isi });
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it("menolak sebelum menulis lewat dashboard, asisten dan wawancara", async () => {
  await expect(buatProduk("t", produk)).rejects.toMatchObject({ status: 400 });
  await expect(kantorToko("t").tambahProduk(produk)).rejects.toMatchObject({ name: "GalatAlat" });
  await expect(penyimpananSupabase().simpanProduk("t", null, produk)).rejects.toMatchObject({ name: "GalatAlat" });
  expect(tulis).not.toHaveBeenCalled();
});

it.each([
  [{ nama: "Avanza" }, { nama: "Avanza", deskripsi: "Pandan" }],
  [{ deskripsi: "jual mobil" }, { nama: "Bolu", deskripsi: "jual mobil" }],
  [{ aktif: true }, { nama: "Bolu", deskripsi: "Pandan" }],
])("memeriksa menu lengkap saat perubahan %j", async (isi, menu) => {
  await expect(ubahProduk("t", "p", isi)).rejects.toMatchObject({ status: 400 });
  expect(model).toHaveBeenCalledWith(menu);
  expect(tulis).not.toHaveBeenCalled();
});

it("tidak menyimpan saat jawaban model tidak jelas", async () => {
  model.mockReturnValue("mungkin TERIMA");
  await expect(buatProduk("t", produk)).rejects.toMatchObject({ status: 503 });
  expect(tulis).not.toHaveBeenCalled();
});

it("menyimpan kue bertema mobil dan melewati pemeriksaan untuk stok", async () => {
  model.mockReturnValue("TERIMA");
  const nama = "Kue bentuk Avanza";
  await expect(buatProduk("t", { ...produk, nama })).resolves.toMatchObject({ nama });
  await expect(ubahProduk("t", "p", { stok: 5 })).resolves.toMatchObject({ stok: 5 });
  expect(model).toHaveBeenCalledTimes(1);
});

it("menolak hapus kue permanen jika sudah pernah ada transaksi", async () => {
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (String(url).includes("/rest/v1/produk") && init.method === "GET") return Response.json({ id: "p-1" });
    if (String(url).includes("/rest/v1/pesanan_item")) return Response.json([{ id: "pi-1" }]);
    if (String(url).includes("/rest/v1/reservasi")) return Response.json([]);
    tulis(init.method);
    return Response.json({ id: "p-1" });
  });
  await expect(hapusProduk("t", "p-1")).rejects.toMatchObject({ status: 409, code: "status_tidak_sesuai" });
  expect(tulis).not.toHaveBeenCalled();
});

it("menghapus kue permanen jika belum pernah ada pesanan atau reservasi", async () => {
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (String(url).includes("/rest/v1/produk") && init.method === "GET") return Response.json({ id: "p-2" });
    if (String(url).includes("/rest/v1/pesanan_item")) return Response.json([]);
    if (String(url).includes("/rest/v1/reservasi")) return Response.json([]);
    if (String(url).includes("/rest/v1/produk") && init.method === "DELETE") {
      tulis("DELETE");
      return Response.json({ id: "p-2" });
    }
    return Response.json([]);
  });
  await expect(hapusProduk("t", "p-2")).resolves.toEqual({ terhapus: true, id: "p-2" });
  expect(tulis).toHaveBeenCalledWith("DELETE");
});
