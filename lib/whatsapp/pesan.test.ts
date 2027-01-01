import { expect, it } from "vitest";
import { pesananContoh, tokoContoh } from "@/lib/agen/uji/penyimpanan-memori";
import { tulisNota, tulisUangBelumMasuk, type PesananUntukPesan } from "./pesan";

const pesanan = (ubah: Partial<PesananUntukPesan> = {}): PesananUntukPesan => ({
  ...pesananContoh({ kode: "JL-0001", tanggal_ambil: "2027-01-04", jam_ambil: "13:00:00", total: 65_000 }),
  token_nota: "token-uji",
  toko: { ...tokoContoh({ rekening: "BCA 123 a.n. Siti" }), nama: "Kue Bunda" },
  ...ubah,
});

it("menyebut hari, tanggal, jam, dan tempat ambil saat pesanan diterima", () => {
  const nota = tulisNota(pesanan(), "https://uji");
  expect(nota).toContain("JL-0001 sudah diterima owner Kue Bunda");
  expect(nota).toContain("bisa diambil hari Senin, 4 Januari 2027, 13.00 WIB di Jalan Melati 5, Bogor.");
  expect(nota).not.toContain("Uangnya sudah masuk");
});

it("menyebut alamat antar dan pembayaran yang sudah masuk", () => {
  const nota = tulisNota(pesanan({ cara_terima: "antar", alamat_antar: "Jalan Mawar 3", bukti: [{ status: "cocok" }] }), "https://uji");
  expect(nota).toContain("Uangnya sudah masuk");
  expect(nota).toContain("akan diantar hari Senin, 4 Januari 2027, 13.00 WIB, ke Jalan Mawar 3.");
});

it("meminta pembeli mengecek transfer dengan nominal dan tujuan yang benar", () => {
  const pesan = tulisUangBelumMasuk(pesanan());
  expect(pesan).toContain("Rp65.000 untuk pesanan JL-0001 belum masuk");
  expect(pesan).toContain("- BCA 123 a.n. Siti");
  expect(pesan).toContain("kirim lagi foto buktinya");
});
