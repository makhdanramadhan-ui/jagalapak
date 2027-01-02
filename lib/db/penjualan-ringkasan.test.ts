import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type MutasiBaris = { id: string; pesanan_id: string; jenis: "penjualan" | "refund"; nilai: number; terjadi_pada: string };
type PesananBaris = {
  id: string;
  status: string;
  pelanggan: { kanal: string };
  pembayaran: { status: string }[];
  pesanan_item: { produk_id: string; nama_produk: string; jumlah: number }[];
};

const { mutasiRentangMock, mutasiAsalMock, pesananInMock, gteMock, ltMock, orderCalls } = vi.hoisted(() => ({
  mutasiRentangMock: vi.fn(),
  mutasiAsalMock: vi.fn(),
  pesananInMock: vi.fn(),
  gteMock: vi.fn(),
  ltMock: vi.fn(),
  orderCalls: [] as string[],
}));

vi.mock("@/lib/db/klien", () => ({
  dbServer: () => ({
    from: (tabel: string) => {
      if (tabel === "mutasi_penjualan") {
        return {
          select: (kolom: string) => {
            if (kolom === "pesanan_id") {
              return {
                eq: () => ({
                  eq: () => ({
                    in: (_: string, ids: string[]) => mutasiAsalMock(ids),
                  }),
                }),
              };
            }
            return {
              eq: () => ({
                gte: (_col: string, val: string) => {
                  gteMock(val);
                  return {
                    lt: (_col2: string, val2: string) => {
                      ltMock(val2);
                      return {
                        order: (c1: string) => {
                          orderCalls.push(c1);
                          return {
                            order: (c2: string) => {
                              orderCalls.push(c2);
                              return {
                                range: (dariIdx: number, sampaiIdx: number) => mutasiRentangMock(dariIdx, sampaiIdx),
                              };
                            },
                          };
                        },
                      };
                    },
                  };
                },
              }),
            };
          },
        };
      }
      return {
        select: () => ({
          eq: () => ({
            in: (_: string, ids: string[]) => ({
              returns: () => pesananInMock(ids),
            }),
          }),
        }),
      };
    },
  }),
}));

import { ringkasanPenjualan } from "@/lib/db/penjualan";
import { susunRingkasan } from "@/lib/db/ringkasan";

describe("Phase 6.5 ringkasan penjualan", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    orderCalls.length = 0;
  });

  it("memakai batas setengah terbuka tengah malam WIB, halaman > 1000 stabil, mengecualikan refund yatim dan kanal uji", async () => {
    const halaman1: MutasiBaris[] = Array.from({ length: 1000 }, (_, i) => ({
      id: `m-${i}`,
      pesanan_id: "p-sah",
      jenis: "penjualan",
      nilai: 1000,
      terjadi_pada: "2027-01-31T23:59:59.999500+07:00",
    }));
    const halaman2: MutasiBaris[] = [
      { id: "m-ref-sah", pesanan_id: "p-asal-lama", jenis: "refund", nilai: -25000, terjadi_pada: "2027-01-31T10:00:00+07:00" },
      { id: "m-ref-yatim", pesanan_id: "p-tanpa-asal", jenis: "refund", nilai: -50000, terjadi_pada: "2027-01-31T11:00:00+07:00" },
      { id: "m-uji", pesanan_id: "p-uji", jenis: "penjualan", nilai: 999999, terjadi_pada: "2027-01-31T12:00:00+07:00" },
    ];

    mutasiRentangMock
      .mockResolvedValueOnce({ data: halaman1, error: null })
      .mockResolvedValueOnce({ data: halaman2, error: null });

    pesananInMock.mockResolvedValue({
      data: [
        {
          id: "p-sah",
          status: "selesai",
          pelanggan: { kanal: "whatsapp" },
          pembayaran: [{ status: "lunas" }],
          pesanan_item: [{ produk_id: "kue-1", nama_produk: "Brownies", jumlah: 1 }],
        },
        {
          id: "p-asal-lama",
          status: "selesai",
          pelanggan: { kanal: "web" },
          pembayaran: [{ status: "lunas" }],
          pesanan_item: [{ produk_id: "kue-2", nama_produk: "Bolu", jumlah: 2 }],
        },
        {
          id: "p-tanpa-asal",
          status: "selesai",
          pelanggan: { kanal: "web" },
          pembayaran: [{ status: "lunas" }],
          pesanan_item: [],
        },
        {
          id: "p-uji",
          status: "selesai",
          pelanggan: { kanal: "uji" },
          pembayaran: [{ status: "lunas" }],
          pesanan_item: [{ produk_id: "kue-3", nama_produk: "Uji", jumlah: 5 }],
        },
      ] satisfies PesananBaris[],
      error: null,
    });
    mutasiAsalMock.mockResolvedValue({ data: [{ pesanan_id: "p-asal-lama" }], error: null });

    const hasil = await ringkasanPenjualan("toko-1", "2027-01-31", "2027-01-31");

    expect(gteMock).toHaveBeenCalledWith("2027-01-31T00:00:00+07:00");
    expect(ltMock).toHaveBeenCalledWith("2027-02-01T00:00:00+07:00");
    expect(orderCalls).toEqual(["terjadi_pada", "id", "terjadi_pada", "id"]);
    expect(hasil.total_penjualan).toBe(1_000_000 - 25_000);
    expect(hasil.jumlah_pesanan).toBe(1000);
    expect(hasil.terlaris).toEqual([{ produk_id: "kue-1", nama_produk: "Brownies", jumlah: 1000 }]);
  });

  it("mengizinkan nilai bersih negatif pada periode yang hanya berisi refund tanpa mengubah jumlah transaksi atau terlaris", () => {
    const hasil = susunRingkasan(
      [{ jenis: "refund", nilai: -35000, terjadi_pada: "2027-02-02T09:00:00+07:00", pesanan_item: [{ produk_id: "k1", nama_produk: "Tart", jumlah: 1 }] }],
      "2027-02-01",
      "2027-02-02",
    );
    expect(hasil.total_penjualan).toBe(-35000);
    expect(hasil.jumlah_pesanan).toBe(0);
    expect(hasil.terlaris).toEqual([]);
  });
});
