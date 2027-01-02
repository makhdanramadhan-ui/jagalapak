import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { rpcV2Mock, kirimKeKanalMock, pesanSingleMock } = vi.hoisted(() => ({
  rpcV2Mock: vi.fn(),
  kirimKeKanalMock: vi.fn(),
  pesanSingleMock: vi.fn(),
}));

vi.mock("@/lib/db/v2", () => ({
  rpcV2: rpcV2Mock,
}));

vi.mock("@/lib/whatsapp", () => ({
  kirimKeKanal: kirimKeKanalMock,
  kirimPesan: vi.fn(),
}));

vi.mock("@/lib/db/klien", () => ({
  dbServer: () => ({
    from: () => ({
      select: () => ({
        match: () => ({
          single: () => pesanSingleMock(),
        }),
        eq: () => ({
          eq: () => ({
            order: () => ({
              order: () => ({
                order: () => ({
                  order: () => ({
                    limit: () => ({
                      maybeSingle: () => pesanSingleMock(),
                    }),
                  }),
                }),
              }),
            }),
          }),
        }),
      }),
    }),
  }),
}));

import { GalatPermintaan } from "@/lib/klien/api";
import {
  adalahHasilPasti,
  ambilAtauBuatKunciTertunda,
  bersihkanKunciTertundaLain,
  hapusKunciTertunda,
  sidikAksi,
} from "@/lib/klien/tertunda";
import { prosesKiriman } from "@/lib/kiriman";

function memoriStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    key: (i) => Array.from(map.keys())[i] ?? null,
    removeItem: (k) => { map.delete(k); },
    setItem: (k, v) => { map.set(k, v); },
  };
}

describe("Phase 6.2 pengiriman chat & percobaan ulang", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const store = memoriStorage();
    vi.stubGlobal("window", { localStorage: store });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("mempertahankan kunci tertunda saat refresh tanpa menyimpan isi chat sensitif, memisahkan toko/sesi, dan menghapus saat hasil pasti atau kedaluwarsa", () => {
    const rahasia = "Halo saya mau pesan kue coklat rahasia token=abc123";
    const sidik = sidikAksi(rahasia);
    const k1 = ambilAtauBuatKunciTertunda("chat:toko-a:sesi-1:teks", sidik, 1000);
    const k2 = ambilAtauBuatKunciTertunda("chat:toko-a:sesi-1:teks", sidik, 2000);
    expect(k2).toBe(k1);

    const tersimpan = window.localStorage.getItem("kuelola:tertunda:chat:toko-a:sesi-1:teks") ?? "";
    expect(tersimpan).not.toContain("rahasia");
    expect(tersimpan).not.toContain("token=abc123");

    // Toko atau sesi berbeda memakai kunci berbeda.
    const kLain = ambilAtauBuatKunciTertunda("chat:toko-b:sesi-1:teks", sidik, 2000);
    expect(kLain).not.toBe(k1);

    // Kedaluwarsa > 15 menit menghasilkan kunci baru.
    const kBaru = ambilAtauBuatKunciTertunda("chat:toko-a:sesi-1:teks", sidik, 1000 + 16 * 60 * 1000);
    expect(kBaru).not.toBe(k1);

    // Pergantian akun membersihkan ruang sesi lama.
    bersihkanKunciTertundaLain("chat:toko-a:", "chat:toko-a:sesi-2:teks");
    expect(window.localStorage.getItem("kuelola:tertunda:chat:toko-a:sesi-1:teks")).toBeNull();

    // Hapus saat hasil pasti, tahan saat jaringan putus / 500.
    expect(adalahHasilPasti(new GalatPermintaan(0, "putus"))).toBe(false);
    expect(adalahHasilPasti(new GalatPermintaan(503, "sibuk"))).toBe(false);
    expect(adalahHasilPasti(new GalatPermintaan(409, "kunci_berbeda"))).toBe(true);
    hapusKunciTertunda("chat:toko-b:sesi-1:teks", kLain);
    expect(window.localStorage.getItem("kuelola:tertunda:chat:toko-b:sesi-1:teks")).toBeNull();
  });

  it("pekerja kiriman menandai tak_pasti jika kanal gagal setelah permintaan berpotensi diterima", async () => {
    let dipanggil = 0;
    rpcV2Mock.mockImplementation(async (nama: string) => {
      if (nama === "klaim_kiriman_v2") {
        dipanggil += 1;
        if (dipanggil === 1) {
          return {
            id: "job-1",
            toko: "toko-1",
            pelanggan: "pel-1",
            kanal: "whatsapp",
            jenis: "kirim_balasan",
            sewa: "sewa-1",
            isi: "Halo Kak!",
          };
        }
        return {};
      }
      return { dicatat: true, status: "perlu_cek" };
    });
    pesanSingleMock.mockResolvedValue({ data: { id: "pel-1", kanal: "whatsapp", toko: {} }, error: null });
    kirimKeKanalMock.mockRejectedValue(new Error("ETIMEDOUT"));

    await prosesKiriman();

    expect(rpcV2Mock).toHaveBeenCalledWith(
      "hasil_kiriman_v2",
      expect.objectContaining({
        p_id: "job-1",
        p_hasil: "tak_pasti",
        p_isi: "Halo Kak!",
      }),
      expect.any(String),
    );
  });
});
