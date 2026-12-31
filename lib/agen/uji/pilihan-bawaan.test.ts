import { expect, it } from "vitest";
import { pilihanBawaan } from "../pilihan-bawaan";

it.each([
  ["Paling cepat dipesan berapa hari sebelumnya, Kak?", "Hari itu juga"],
  ["Misalnya H-1 atau hari itu juga. Jadi, pelanggan harus pesan kapan?", "Hari itu juga"],
  ["Brownies sudah saya simpan. Ada kue lain?", "Tambah kue lain"],
  ["Kuenya sudah jadi atau dibuat setelah dipesan?", "Sudah jadi"],
  ["Pembeli bayarnya kapan, Kak?", "Bayar di muka"],
  ["Pembeli bisa bayar lewat apa saja, Kak?", "QRIS"],
  ["GoPay sudah saya catat. Ada cara bayar lain?", "Tambah cara bayar"],
  ["Mau pakai QRIS atau transfer, Kak?", "QRIS"],
])("memberi tombol untuk: %s", (balasan, pertama) => {
  expect(pilihanBawaan(balasan)[0]).toBe(pertama);
});

it("tidak memberi tombol untuk pertanyaan bebas", () => {
  expect(pilihanBawaan("Ada kue lain sudah saya catat. Nama usahanya apa?")).toEqual([]);
});
