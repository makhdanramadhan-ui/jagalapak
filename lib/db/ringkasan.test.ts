import { expect, it } from "vitest";
import { susunRingkasan } from "./ringkasan";

const kue = (produk_id: string, jumlah: number) => ({ produk_id, nama_produk: produk_id, jumlah });

it("mengelompokkan penjualan menurut hari WIB dan mengisi hari kosong", () => {
  const ringkasan = susunRingkasan(
    [
      { total: 100, diputuskan_pada: "2027-01-01T16:59:00Z", pesanan_item: [kue("bolu", 1)] },
      { total: 50, diputuskan_pada: "2027-01-01T17:00:00Z", pesanan_item: [kue("brownies", 3), kue("bolu", 1)] },
    ],
    "2027-01-01",
    "2027-01-03",
  );
  expect(ringkasan).toMatchObject({ total_penjualan: 150, jumlah_pesanan: 2 });
  expect(ringkasan.harian.map((h) => h.total)).toEqual([100, 50, 0]);
  expect(ringkasan.terlaris.map((t) => [t.produk_id, t.jumlah])).toEqual([
    ["brownies", 3],
    ["bolu", 2],
  ]);
});
