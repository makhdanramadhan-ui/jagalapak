import { describe, expect, it } from "vitest";
import { SATUAN_UMUM, skemaSatuan, tulisHarga, tulisJumlah } from "./satuan";

describe("satuan harga", () => {
  it("merapikan awalan per dan garis miring", () => {
    expect(skemaSatuan.parse(" Per Loyang ")).toBe("loyang");
    expect(skemaSatuan.parse("/ kotak")).toBe("kotak");
    expect(skemaSatuan.parse("toples")).toBe("toples");
    expect(skemaSatuan.parse("")).toBe("");
  });

  it("menolak satuan lebih dari 20 karakter", () => {
    expect(skemaSatuan.safeParse("a".repeat(21)).success).toBe(false);
  });

  it("menulis harga dengan satuan bila ada", () => {
    expect(tulisHarga({ harga: 55000, satuan: "loyang" })).toBe("Rp55.000 per loyang");
    expect(tulisHarga({ harga: 55000, satuan: "" })).toBe("Rp55.000");
  });

  it("menulis jumlah dengan satuan bila ada", () => {
    expect(tulisJumlah(2, { satuan: "kotak" })).toBe("2 kotak");
    expect(tulisJumlah(2, { satuan: "" })).toBe("2");
  });

  it("menyediakan satuan umum untuk saran", () => {
    expect(SATUAN_UMUM).toEqual(["loyang", "kotak", "toples", "buah", "potong"]);
  });
});
