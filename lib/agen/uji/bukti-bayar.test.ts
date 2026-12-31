import { describe, expect, it } from "vitest";
import { namaMirip, nilaiBukti, type Bacaan } from "../bukti-bayar";

const bca = { metode: "BCA", nomor: "1234567890", atas_nama: "Siti Aminah" };
const gopay = { metode: "GoPay", nomor: "081234567890", atas_nama: "Siti Aminah" };
const tagihan = {
  total: 110_000,
  penerimaSah: ["KUE BUNDA", "Siti Aminah"],
  rekening: [bca, gopay],
  namaQris: "KUE BUNDA",
  dipesanPada: "2027-01-04",
  jamPesan: "13:00",
  hariIni: "2027-01-05",
};
const bacaan = (ubah: Partial<Bacaan> = {}): Bacaan => ({
  bukti_pembayaran: true,
  berhasil: true,
  nominal: 110_000,
  penerima: "KUE BUNDA",
  metode_tujuan: "QRIS",
  nomor_tujuan: null,
  pengirim: "BUDI SANTOSO",
  metode_pengirim: "BCA mobile",
  tanggal: "2027-01-05",
  jam: "14:05",
  zona: null,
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
    [{ tanggal: "2027-01-04", jam: "09:10" }, "sebelum pesanan ini dibuat jam 13.00 WIB"],
  ])("menolak %j", (ubah, alasan) => {
    const hasil = nilaiBukti(bacaan(ubah), tagihan);
    expect(hasil.cocok).toBe(false);
    expect(hasil.alasan).toContain(alasan);
  });

  it("menulis semua rincian yang dibutuhkan owner untuk mencari uangnya", () => {
    expect(nilaiBukti(bacaan({ penerima: "SITI A*****", metode_tujuan: "BCA", nomor_tujuan: "******7890" }), tagihan).temuan).toEqual([
      "Nominal: Rp110.000",
      "Waktu transfer: Selasa, 5 Januari 2027, jam 14.05",
      "Pengirim: BUDI SANTOSO, BCA mobile",
      "Penerima: SITI A*****, BCA, ******7890",
      "Nomor referensi: 123",
      "Cek uang di: BCA 1234567890 a.n. Siti Aminah",
    ]);
  });

  it("menerima jam yang tidak terlihat atau selisih sedikit, dan menuliskannya", () => {
    const dekat = nilaiBukti(bacaan({ tanggal: "2027-01-04", jam: "12:55" }), tagihan);
    expect(dekat.cocok).toBe(true);
    const kosong = nilaiBukti(bacaan({ jam: null, pengirim: null, metode_pengirim: null }), tagihan);
    expect(kosong.cocok).toBe(true);
    expect(kosong.temuan.join("\n")).toMatch(/jam tidak terlihat[\s\S]*Pengirim: tidak terlihat/);
  });

  it("tetap menulis rincian pada bukti yang ditolak", () => {
    const { temuan } = nilaiBukti(bacaan({ nominal: 11_000 }), tagihan);
    expect(temuan[0]).toContain("seharusnya");
    expect(temuan.join()).toContain("jam 14.05");
  });

  it("memperingatkan nomor tujuan yang bukan milik toko", () => {
    const { temuan } = nilaiBukti(bacaan({ penerima: "Siti Aminah", metode_tujuan: "BNI", nomor_tujuan: "5556667" }), tagihan);
    expect(temuan.at(-1)).toContain("Perhatikan: nomor tujuan 5556667");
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
