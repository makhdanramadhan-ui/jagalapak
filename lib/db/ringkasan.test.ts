import { expect, it } from "vitest";
import { susunRingkasan } from "./ringkasan";

const kue = (produk_id: string, jumlah: number) => ({ produk_id, nama_produk: produk_id, jumlah });

it("mengelompokkan mutasi menurut hari WIB, mengurangi refund, dan mengisi hari kosong", () => {
  const ringkasan = susunRingkasan(
    [
      {
        nilai: 100,
        terjadi_pada: "2027-01-01T16:59:00Z",
        jenis: "penjualan",
        pesanan_item: [kue("bolu", 1)],
      },
      {
        nilai: 50,
        terjadi_pada: "2027-01-01T17:00:00Z",
        jenis: "penjualan",
        pesanan_item: [kue("brownies", 3), kue("bolu", 1)],
      },
      { nilai: -20, terjadi_pada: "2027-01-02T03:00:00Z", jenis: "refund", pesanan_item: [kue("bolu", 1)] },
    ],
    "2027-01-01",
    "2027-01-03",
  );
  expect(ringkasan).toMatchObject({ total_penjualan: 130, jumlah_pesanan: 2 });
  expect(ringkasan.harian.map((h) => h.total)).toEqual([100, 30, 0]);
  expect(ringkasan.terlaris.map((t) => [t.produk_id, t.jumlah])).toEqual([
    ["brownies", 3],
    ["bolu", 2],
  ]);
});
