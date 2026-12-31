import { expect, it } from "vitest";
import { pesanMasuk, potongPesan } from "./pesan";

const percakapan = (...data: object[]) => ({ data: [{ id: "k", messages: { data } }] });
const pesan = (id: string, jam: string, ubah: object = {}) => ({
  id,
  created_time: `2026-12-31T${jam}:00+0000`,
  from: { id: "pembeli", username: "rani" },
  message: "halo",
  ...ubah,
});
const sejak = new Date("2026-12-31T10:00:00Z");

it("mengurutkan pesan pembeli dari yang paling lama dan melewati balasan toko", () => {
  const isi = percakapan(
    pesan("c", "13:00"),
    pesan("b", "12:00", { from: { id: "toko" } }),
    pesan("a", "11:00"),
    pesan("lama", "09:00"),
  );
  expect(pesanMasuk(isi, "toko", sejak).map((p) => p.id)).toEqual(["a", "c"]);
});

it("menandai kiriman tanpa tulisan", () => {
  expect(pesanMasuk(percakapan(pesan("a", "11:00", { message: "" })), "toko", sejak)).toEqual([
    { id: "a", dari: "pembeli", nama: "rani", teks: null },
  ]);
});

it("memotong pesan panjang tanpa memutus kata atau melewati batas Instagram", () => {
  const isi = "kué lapis ".repeat(250).trim();
  const potongan = potongPesan(isi);
  expect(potongan.length).toBeGreaterThan(1);
  expect(potongan.every((p) => Buffer.byteLength(p) <= 1000)).toBe(true);
  expect(potongan.join(" ")).toBe(isi);
  expect(potongPesan("Halo Kak")).toEqual(["Halo Kak"]);
});
