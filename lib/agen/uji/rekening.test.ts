import { describe, expect, it } from "vitest";
import { bacaRekening, metodeBelumLengkap, nomorTertukar, penerimaSah } from "../rekening";
import { tulisTagihan } from "../tagihan";
import { tokoContoh } from "./penyimpanan-memori";

const banyak = tokoContoh({
  cara_bayar: "di_muka",
  qris_url: "https://uji/qris.png",
  nama_penerima: "KUE BUNDA",
  rekening: "BCA 1234567890 a.n. Siti Aminah\nGoPay 0812-3456-7890 a.n. Budi",
});

it("menampilkan semua cara bayar dalam satu tagihan", () => {
  expect(tulisTagihan(banyak, { kode: "JL-0001", total: 65_000, bukti: [], kedaluwarsa_pada: "2027-01-04T09:45:00Z" })).toBe(
    [
      "Pembayaran JL-0001: Rp65.000",
      "Bayar lewat salah satu:",
      "- QRIS a.n. KUE BUNDA",
      "- BCA 1234567890 a.n. Siti Aminah",
      "- GoPay 0812-3456-7890 a.n. Budi",
      "Dibayar paling lambat Senin 16.45 WIB ya, lewat dari itu pesanan batal otomatis.",
      "Setelah bayar, kirim foto buktinya di chat ini ya, Kak.",
    ].join("\n"),
  );
});

describe("bacaRekening", () => {
  it("membaca tulisan lama yang namanya terpisah", () => {
    const toko = { rekening: "Bank Jago 1234", nama_penerima: "Rani" };
    expect(bacaRekening(toko)).toEqual([{ metode: "Bank Jago", nomor: "1234", atas_nama: "Rani" }]);
  });
});

it("mengumpulkan semua nama penerima, dan tidak menolak bukti kalau ada nama yang tidak diketahui", () => {
  expect(penerimaSah(banyak)).toEqual(["KUE BUNDA", "Siti Aminah", "Budi"]);
  expect(penerimaSah({ ...banyak, nama_penerima: "" })).toEqual([]);
});

describe("metodeBelumLengkap", () => {
  const kosong = { qris_url: null, rekening: "", nama_penerima: "" };

  it("mengingat semua metode yang disebut sampai tersimpan", () => {
    const ucapan = ["qris, bca, mandiri sama gopay"];
    expect(metodeBelumLengkap(ucapan, kosong)).toEqual(["QRIS", "BCA", "Mandiri", "GoPay"]);
    expect(metodeBelumLengkap(ucapan, { ...kosong, rekening: "BCA 1 a.n. A\nmandiri 2 a.n. A" })).toEqual(["QRIS", "GoPay"]);
    expect(metodeBelumLengkap(ucapan, banyak)).toEqual(["Mandiri"]);
  });

  it("melupakan metode yang dibatalkan penjual", () => {
    expect(metodeBelumLengkap(["bca sama gopay", "gopay nya gak jadi"], kosong)).toEqual(["BCA"]);
    expect(metodeBelumLengkap(["bca sama gopay", "gopay gak jadi", "ga pake bca"], kosong)).toEqual([]);
  });
});

describe("nomorTertukar", () => {
  const mandiri = { metode: "Mandiri", nomor: "998877", atas_nama: "Siti" };
  const gopay = { metode: "GoPay", nomor: "9988-77", atas_nama: "Siti" };

  it("menolak nomor bank yang dipakai untuk e-wallet lain", () => {
    expect(nomorTertukar(gopay, [mandiri, gopay], ["mandiri sama gopay", "mandiri 998877 siti juga"])).toBe("Mandiri");
  });

  it("membolehkan nomor yang memang sama", () => {
    expect(nomorTertukar(gopay, [mandiri, gopay], ["gopay nomornya sama"])).toBeNull();
    expect(nomorTertukar(gopay, [mandiri, gopay], ["mandiri dan gopay 998877"])).toBeNull();
  });
});
