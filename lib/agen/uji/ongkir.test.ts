import { expect, it } from "vitest";
import { bacaAturanTarif, bacaTarifOngkir, ringkasWilayah, tulisWilayahDanTarif } from "../ongkir";

it("menulis dan membaca tarif ongkir bertingkat berdasarkan radius", () => {
  const teks = tulisWilayahDanTarif("Maksimal 2 km", {
    tarif: [
      { label: "<=1 km", harga: 10_000 },
      { label: ">1-2 km", harga: 20_000 },
    ],
  });
  expect(teks).toBe("Maksimal 2 km | Tarif: <=1 km = Rp10.000; >1-2 km = Rp20.000");
  expect(bacaTarifOngkir(teks)).toEqual([
    { label: "<=1 km", harga: 10_000 },
    { label: ">1-2 km", harga: 20_000 },
  ]);
  expect(ringkasWilayah(teks)).toBe("Maksimal 2 km");
});

it("mendukung tarif per meter atau per km secara fleksibel", () => {
  const teks = tulisWilayahDanTarif("Maks 3 km", { aturanTarif: "Rp1.000 per 100 m" });
  expect(teks).toBe("Maks 3 km | Tarif: Rp1.000 per 100 m");
  expect(bacaAturanTarif(teks)).toBe("Rp1.000 per 100 m");
  expect(bacaTarifOngkir(teks)).toEqual([]);
});

it("mengembalikan array kosong untuk toko dengan satu tarif tetap", () => {
  expect(bacaTarifOngkir("Paling jauh 5 km")).toEqual([]);
  expect(bacaAturanTarif("Paling jauh 5 km")).toBeNull();
});
