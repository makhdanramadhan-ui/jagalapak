import { expect, it } from "vitest";
import { klaimTanpaAlat } from "../klaim";

const aturan = [
  { kata: "ajukan", alat: ["ajukan_pesanan"] },
  { kata: "simpan|ubah", alat: ["simpan_produk"] },
];

it.each([
  ["Pesanan sudah saya ajukan ke penjual ya Kak.", "ajukan_pesanan"],
  ["Baik Kak, harga Bolu saya ubah jadi Rp45.000 ya.", "simpan_produk"],
  ["Baik Kak, harga Bolu kita ubah jadi Rp45.000 ya.", "simpan_produk"],
  ["Sip.\nBolu sudah disimpan. Ada kue lain?", "simpan_produk"],
])("mengenali klaim: %s", (balasan, alat) => {
  expect(klaimTanpaAlat(balasan, new Set(), aturan)).toBe(alat);
  expect(klaimTanpaAlat(balasan, new Set([alat]), aturan)).toBeNull();
});

it.each(["Boleh saya ajukan ke penjual?", "Brownies ada 5, Kak.", "Mau diubah jadi berapa?", "Sekarang kita simpan kue berikutnya."])(
  "membiarkan: %s",
  (balasan) => expect(klaimTanpaAlat(balasan, new Set(), aturan)).toBeNull(),
);
