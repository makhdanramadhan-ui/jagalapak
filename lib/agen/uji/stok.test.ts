import { expect, it } from "vitest";
import { stokTersedia } from "../stok";
import { produkContoh } from "./penyimpanan-memori";

it("mengurangi stok yang sedang ditahan pembeli lain tanpa menjadi minus", () => {
  const produk = [produkContoh({ id: "a", stok: 5 }), produkContoh({ id: "b", stok: 1 }), produkContoh({ id: "c", stok: 2 })];
  const hasil = stokTersedia(produk, [{ produk_id: "a", jumlah: 3 }, { produk_id: "b", jumlah: 4 }]);
  expect(hasil.map((p) => p.stok)).toEqual([2, 0, 2]);
});
