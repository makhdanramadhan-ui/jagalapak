import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { rpcMock, kirimPesanMock } = vi.hoisted(() => ({
  rpcMock: vi.fn(),
  kirimPesanMock: vi.fn(),
}));

vi.mock("@/lib/db/klien", () => ({
  dbServer: () => ({ rpc: rpcMock }),
}));

vi.mock("@/lib/whatsapp", () => ({
  kirimPesan: kirimPesanMock,
}));

vi.mock("@/lib/notifikasi", () => ({
  kabariPenjual: vi.fn(),
}));

vi.mock("@/lib/pembayaran", () => ({
  terimaBukti: vi.fn(),
  laporkanFoto: vi.fn(),
}));

import { layaniPelanggan } from "@/lib/agen/agen-toko";
import type { Penyedia } from "@/lib/agen/model";
import { isiMemori, pelangganContoh, penyimpananMemori, tokoContoh } from "@/lib/agen/uji/penyimpanan-memori";
import { sampaikan } from "@/lib/pesan-masuk";

describe("Phase 6.1 pengambilalihan percakapan", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    kirimPesanMock.mockResolvedValue(undefined);
    vi.stubGlobal("fetch", async () => Response.json({ choices: [{ message: { content: "Halo Kak!" } }] }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("layaniPelanggan diam saat menunggu_penjual atau manual aktif, dan aktif lagi setelah manual_sampai lewat", async () => {
    const toko = tokoContoh();
    const sekarang = new Date("2027-01-02T12:00:00+07:00");
    const penyedia: Penyedia[] = [{ nama: "mock", url: "https://mock.uji", kunci: "k", model: "m", simpanJejakPikir: false }];

    const memTunggu = penyimpananMemori(isiMemori({
      toko,
      pelanggan: [pelangganContoh({ id: "c1", toko_id: toko.id, perlu_dibalas: false, mode_percakapan: "menunggu_penjual", manual_sampai: null })],
    }));
    expect(await layaniPelanggan({ penyimpanan: memTunggu, penyedia, sekarang, jedaMs: 0 }, { pelangganId: "c1", pesan: "halo" })).toEqual({ balasan: null });

    const memManual = penyimpananMemori(isiMemori({
      toko,
      pelanggan: [pelangganContoh({ id: "c2", toko_id: toko.id, perlu_dibalas: false, mode_percakapan: "manual", manual_sampai: "2027-01-02T12:15:00+07:00" })],
    }));
    expect(await layaniPelanggan({ penyimpanan: memManual, penyedia, sekarang, jedaMs: 0 }, { pelangganId: "c2", pesan: "halo" })).toEqual({ balasan: null });

    const memLewat = penyimpananMemori(isiMemori({
      toko,
      pelanggan: [pelangganContoh({ id: "c3", toko_id: toko.id, perlu_dibalas: false, mode_percakapan: "manual", manual_sampai: "2027-01-02T11:59:00+07:00" })],
    }));
    const hasil = await layaniPelanggan({ penyimpanan: memLewat, penyedia, sekarang, jedaMs: 0 }, { pelangganId: "c3", pesan: "halo" });
    expect(hasil.balasan).toBe("Halo Kak!");
  });

  it("sampaikan tidak mengirim balasan AI jika boleh_balas_ai_v3 mengembalikan false", async () => {
    rpcMock.mockResolvedValue({ data: false, error: null });
    await sampaikan("c1", { balasan: "Balasan AI telat" }, true);
    expect(rpcMock).toHaveBeenCalledWith("boleh_balas_ai_v3", { p_pelanggan_id: "c1" });
    expect(kirimPesanMock).not.toHaveBeenCalled();

    rpcMock.mockResolvedValue({ data: true, error: null });
    await sampaikan("c1", { balasan: "Balasan AI sah" }, true);
    expect(kirimPesanMock).toHaveBeenCalledWith({ pelangganId: "c1", isi: "Balasan AI sah", fotoUrl: undefined });
  });
});
