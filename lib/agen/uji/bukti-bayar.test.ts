import { describe, expect, it } from "vitest";
import { namaMirip, nilaiBukti, type Bacaan } from "../bukti-bayar";

const tagihan = { total: 110_000, penerimaSah: ["KUE BUNDA", "Siti Aminah"], dipesanPada: "2027-01-04", hariIni: "2027-01-05" };
const bacaan = (ubah: Partial<Bacaan> = {}): Bacaan => ({
  bukti_pembayaran: true,
  berhasil: true,
  nominal: 110_000,
  penerima: "KUE BUNDA",
  tanggal: "2027-01-05",
  nomor_referensi: "123",
  ...ubah,
});

describe("nilaiBukti", () => {
  it("menerima bukti yang sesuai tagihan", () => {
    expect(nilaiBukti(bacaan(), tagihan)).toMatchObject({ cocok: true, alasan: null });
  });

  it("menerima bukti ke salah satu rekening toko yang lain namanya", () => {
    expect(nilaiBukti(bacaan({ penerima: "SITI A*****" }), tagihan).cocok).toBe(true);
  });

  it.each([
    [{ bukti_pembayaran: false }, "bukan bukti"],
    [{ berhasil: false }, "belum tertulis berhasil"],
    [{ nominal: null }, "tidak terbaca"],
    [{ nominal: 11_000 }, "Rp11.000, seharusnya Rp110.000"],
    [{ nominal: 110_001 }, "seharusnya"],
    [{ penerima: "WARUNG JAYA" }, "WARUNG JAYA"],
    [{ tanggal: "2027-01-03" }, "Tanggal"],
    [{ tanggal: "2027-01-06" }, "Tanggal"],
  ])("menolak %j", (ubah, alasan) => {
    const hasil = nilaiBukti(bacaan(ubah), tagihan);
    expect(hasil.cocok).toBe(false);
    expect(hasil.alasan).toContain(alasan);
  });

  it("memberi tahu owner bagian yang tidak terlihat", () => {
    const hasil = nilaiBukti(bacaan({ penerima: null, tanggal: null }), tagihan);
    expect(hasil.cocok).toBe(true);
    expect(hasil.temuan.join()).toMatch(/penerima tidak terlihat.*Tanggal tidak terlihat/);
  });
});

it.each([
  ["SI** NUR******", "Siti Nurhaliza", true],
  ["Kue Bunda Bogor", "KUE BUNDA", true],
  ["KUE LEZAT", "KUE BUNDA", false],
  ["***", "KUE BUNDA", false],
])("membandingkan nama %s dengan %s", (terbaca, diharapkan, hasil) => {
  expect(namaMirip(terbaca, diharapkan)).toBe(hasil);
});
