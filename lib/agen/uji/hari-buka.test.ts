import { expect, it } from "vitest";
import { hariTutup, tulisHariBuka } from "../hari-buka";
import { alasanTanggalDitolak, tanggalTerdekat } from "../tanggal";

it.each([
  ["Senin-Sabtu, 08.00-17.00", ["Minggu"]],
  ["Setiap hari, 07.00-15.00", []],
  ["senin sampai jumat jam 8-5", ["Minggu", "Sabtu"]],
  ["Senin, Rabu, Jumat", ["Minggu", "Selasa", "Kamis", "Sabtu"]],
  ["Jum'at-Minggu 10.00-20.00", ["Senin", "Selasa", "Rabu", "Kamis"]],
  ["Senin-Jumat 08.00-17.00, Sabtu 08.00-12.00", ["Minggu"]],
  ["Setiap hari, Minggu tutup", ["Minggu"]],
  ["Senin-Sabtu, Minggu libur", ["Minggu"]],
  ["Buka tiap hari kecuali hari Senin dan Selasa", ["Senin", "Selasa"]],
  ["08.00-17.00", []],
  ["", []],
])("membaca hari tutup dari %j", (jamBuka, tutup) => {
  expect(hariTutup(jamBuka)).toEqual(tutup);
});

it.each([
  [["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"], "Senin-Sabtu"],
  [["Minggu", "Sabtu", "Jumat"], "Jumat-Minggu"],
  [["Senin", "Rabu"], "Senin, Rabu"],
  [["Senin", "Selasa", "Kamis"], "Senin, Selasa, Kamis"],
] as const)("menulis hari buka yang terbaca lagi dengan arti sama", (hari, teks) => {
  expect(tulisHariBuka(hari)).toBe(teks);
  expect(hariTutup(teks)).toHaveLength(7 - hari.length);
});

it("menolak tanggal ambil di hari tutup dan menawarkan hari buka berikutnya", () => {
  const aturan = {
    toko: { minimal_hari_pesan: 0, kapasitas_harian: null, jam_buka: "Senin-Sabtu, 08.00-17.00" },
    adaPreorder: false,
    hariIni: "2027-01-01",
    jadwal: { tutup: ["2027-01-04"], terisi: {} },
  };
  expect(alasanTanggalDitolak("2027-01-03", aturan)).toBe("tutup");
  expect(tanggalTerdekat("2027-01-03", aturan)).toBe("2027-01-05");
});
