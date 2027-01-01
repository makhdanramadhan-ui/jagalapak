import { expect, it } from "vitest";
import { gayaWarna, labelWarna, normalisasiWarna, warnaKeHex } from "./warna";

it("menerima preset warna termasuk pink, krem, dan ungu", () => {
  expect(normalisasiWarna("Ungu")).toBe("ungu");
  expect(normalisasiWarna(" pink ")).toBe("pink");
  expect(normalisasiWarna("krem")).toBe("krem");
});

it("menormalisasi kode hex 3 dan 6 digit menjadi huruf kecil", () => {
  expect(normalisasiWarna("#F0A")).toBe("#ff00aa");
  expect(normalisasiWarna("#7C3AED")).toBe("#7c3aed");
  expect(normalisasiWarna("#00ff00")).toBe("#00ff00");
});

it("menolak teks bukan warna atau kode hex tidak valid", () => {
  expect(normalisasiWarna("merah-muda")).toBeNull();
  expect(normalisasiWarna("#12345")).toBeNull();
  expect(normalisasiWarna("#f00ff00")).toBeNull();
});

it("menghasilkan variabel CSS untuk warna hex bebas", () => {
  const gaya = gayaWarna("#7c3aed") as Record<string, string>;
  expect(gaya["--toko"]).toBe("#7c3aed");
  expect(gaya["--toko-muda"]).toMatch(/^#[0-9a-f]{6}$/);
  expect(warnaKeHex("ungu")).toBe("#6d3b8e");
  expect(labelWarna("#7c3aed")).toBe("#7C3AED");
});
