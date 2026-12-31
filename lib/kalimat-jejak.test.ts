import { expect, it } from "vitest";
import { kalimatJejak } from "./kalimat-jejak";

it("menjelaskan pemeriksaan tanggal dan stok dengan kalimat biasa", () => {
  const masukan = { tanggal: "2027-01-09", produk_id: ["x"] };
  expect(kalimatJejak({ alat: "cek_tanggal", masukan, hasil: { bisa: true, alasan: null } }, [])).toBe(
    "Memeriksa Sabtu, 9 Januari 2027: masih bisa",
  );
  expect(kalimatJejak({ alat: "cek_tanggal", masukan, hasil: { bisa: false, alasan: "penuh" } }, [])).toContain("sudah penuh");
  expect(kalimatJejak({ alat: "cek_stok", masukan: { produk_id: "x" }, hasil: { cukup: false, stok: 2 } }, [])).toBe(
    "Memeriksa stok kue: kurang, sisa 2",
  );
});

it("tidak menampilkan langkah gagal, alat asing, atau isi yang rusak", () => {
  const galat = { error: { code: "stok_kurang", message: "teknis" } };
  expect(kalimatJejak({ alat: "simpan_draf", masukan: {}, hasil: galat }, [])).toBeNull();
  expect(kalimatJejak({ alat: "asing", masukan: null, hasil: null }, [])).toBeNull();
  expect(kalimatJejak({ alat: "cek_tanggal", masukan: "{rusak", hasil: { bisa: true } }, [])).toBe(
    "Memeriksa tanggal ambil: masih bisa",
  );
});
