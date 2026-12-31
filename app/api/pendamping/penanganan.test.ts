import { beforeEach, expect, it, vi } from "vitest";
import { kirimKePendamping, TerlaluSering } from "@/lib/agen";
import { terimaPesanPenjual } from "./penanganan";

vi.mock("@/lib/agen", () => ({
  BATAS_PANJANG_PESAN: 1000,
  TerlaluSering: class extends Error {},
  bacaPendampingan: vi.fn(),
  kirimKePendamping: vi.fn(),
}));

const kirim = vi.mocked(kirimKePendamping);
const permintaan = (body: string) => new Request("https://jagalapak.uji/api/pendamping", { method: "POST", body });

beforeEach(() => {
  kirim.mockReset();
});

it("memakai toko dari server walaupun body menyebut toko lain", async () => {
  await terimaPesanPenjual("toko-a", permintaan(JSON.stringify({ pesan: " halo ", tokoId: "toko-b", toko_id: "toko-b" })));
  expect(kirim).toHaveBeenCalledWith({ tokoId: "toko-a", pesan: "halo" });
});

it.each(["", "bukan json", "{}", '{"pesan":"   "}', JSON.stringify({ pesan: "a".repeat(1001) })])(
  "menolak masukan tidak sah %#",
  async (body) => {
    const respons = await terimaPesanPenjual("toko-a", permintaan(body));
    expect(respons.status).toBe(400);
    expect(await respons.json()).toMatchObject({ error: { code: "masukan_tidak_valid" } });
    expect(kirim).not.toHaveBeenCalled();
  },
);

it("membalas 429 saat batas pesan habis", async () => {
  kirim.mockRejectedValue(new TerlaluSering());
  const respons = await terimaPesanPenjual("toko-a", permintaan('{"pesan":"halo"}'));
  expect(respons.status).toBe(429);
  expect(await respons.json()).toMatchObject({ error: { code: "terlalu_sering" } });
});
