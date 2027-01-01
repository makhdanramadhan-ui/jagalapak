import { describe, expect, it } from "vitest";
import { buatAlatAsisten, diperintahkan } from "../alat-asisten";
import type { Kantor, PesananToko } from "../kantor";
import type { IsiProduk } from "../penyimpanan";
import { pesananContoh, produkContoh, tokoContoh } from "./penyimpanan-memori";

function siapkan(ucapan = "") {
  const toko = tokoContoh();
  const produk = [produkContoh({ id: "brownies", stok: 5 })];
  const pesanan: PesananToko[] = [
    { ...pesananContoh({ id: "p8", kode: "JL-0008", status: "menunggu", tanggal_ambil: "2027-01-08" }), pelanggan: { nama: null }, bukti: [] },
  ];
  const putusan: string[] = [];
  const tutup: string[] = [];
  const kantor: Kantor = {
    toko: async () => toko,
    produk: async () => produk,
    aturan: async () => [],
    tanggalTutup: async () => [],
    pesanan: async () => pesanan,
    penjualan: async () => ({ total_penjualan: 0, jumlah_pesanan: 0, harian: [], terlaris: [] }),
    chatPerluDibalas: async () => [],
    ubahToko: async (isi) => Object.assign(toko, isi),
    tambahProduk: async (isi) => {
      const baru = produkContoh(isi);
      produk.push(baru);
      return baru;
    },
    ubahProduk: async (id, isi: Partial<IsiProduk>) => {
      const i = produk.findIndex((p) => p.id === id);
      produk[i] = { ...produk[i], ...isi };
      return produk[i];
    },
    simpanAturan: async (topik, isi) => ({ id: "a", toko_id: toko.id, topik, isi }),
    hapusAturan: async () => null,
    tutupTanggal: async (tanggal) => tutup.push(tanggal),
    bukaTanggal: async () => null,
    terima: async (id) => putusan.push(`terima ${id}`),
    tolak: async (id, _versi, alasan) => putusan.push(`tolak ${id} ${alasan}`),
    siapkan: async (id) => putusan.push(`siap ${id}`),
    selesaikan: async (id) => putusan.push(`selesai ${id}`),
  };
  const { alat, samping } = buatAlatAsisten(kantor, ucapan);
  const panggil = (nama: string, masukan: unknown) => alat.find((a) => a.nama === nama)!.jalankan(masukan);
  return { toko, produk, putusan, tutup, samping, panggil };
}

describe("putuskan_pesanan", () => {
  it("menunggu tombol konfirmasi kalau owner belum menyebut kodenya", async () => {
    const { panggil, putusan, samping } = siapkan("terima semua pesanan");
    await expect(panggil("putuskan_pesanan", { kode: "JL-0008", keputusan: "terima" })).resolves.toMatchObject({
      menunggu_konfirmasi: true,
    });
    expect(putusan).toEqual([]);
    expect(samping.pilihan).toEqual(["Terima JL-0008"]);
  });

  it("menjalankan perintah owner yang menyebut kodenya", async () => {
    const terima = siapkan("Terima JL-0008");
    await terima.panggil("putuskan_pesanan", { kode: "JL-0008", keputusan: "terima" });
    expect(terima.putusan).toEqual(["terima p8"]);
    const tolak = siapkan("tolak jl 8, bahannya habis");
    await tolak.panggil("putuskan_pesanan", { kode: "JL-0008", keputusan: "tolak", alasan: "Bahan habis" });
    expect(tolak.putusan).toEqual(["tolak p8 Bahan habis"]);
  });

  it("keluhan uang belum masuk tidak dianggap perintah terima atau tolak", () => {
    expect(diperintahkan("JL-0008 uangnya belum masuk", "terima", "JL-0008")).toBe(false);
    expect(diperintahkan("JL-0008 uangnya belum masuk", "tolak", "JL-0008")).toBe(false);
  });

  it("menolak menyelesaikan pesanan yang belum diterima dan menolak tanpa alasan", async () => {
    const { panggil, putusan } = siapkan("selesai JL-0008, tolak JL-0008");
    await expect(panggil("putuskan_pesanan", { kode: "JL-0008", keputusan: "selesai" })).rejects.toMatchObject({ code: "status_tidak_sesuai" });
    await expect(panggil("putuskan_pesanan", { kode: "JL-0008", keputusan: "tolak" })).rejects.toThrow("alasan");
    expect(putusan).toEqual([]);
  });

  it.each([
    ["terima JL-0008", true],
    ["acc yang 0008 ya", true],
    ["jangan terima JL-0008 dulu", false],
    ["terima JL-0080", false],
    ["terima 8 kue", false],
    ["JL-0008 isinya apa?", false],
  ])("%s dianggap perintah: %s", (ucapan, hasil) => {
    expect(diperintahkan(ucapan, "terima", "JL-0008")).toBe(hasil);
  });
});

it.each([
  ["Tolak JL-0008: bahannya tidak ada", true],
  ["jangan ditolak JL-0008", false],
  ["tidak jadi tolak JL-0008", false],
])("perintah tolak dari %s: %s", (ucapan, hasil) => {
  expect(diperintahkan(ucapan, "tolak", "JL-0008")).toBe(hasil);
});

describe("ubah toko dan kue", () => {
  it("mengubah harga dan stok lalu menyebut nilai lama dan baru", async () => {
    const { produk, samping, panggil } = siapkan();
    await panggil("ubah_kue", { produk_id: "brownies", harga: 60_000, stok: 10 });
    expect(produk[0]).toMatchObject({ harga: 60_000, stok: 10 });
    expect(samping.tersimpan).toEqual(["Brownies: Rp50.000 jadi Rp60.000, stok 5 jadi 10"]);
  });

  it("menolak harga janggal dan kue kembar", async () => {
    const { produk, panggil } = siapkan();
    await expect(panggil("ubah_kue", { produk_id: "brownies", harga: 60 })).rejects.toThrow("Rp60.000");
    await expect(panggil("tambah_kue", { nama: "brownies", harga: 60_000, satuan: "kotak", cara_jual: "siap", stok: 1 })).rejects.toThrow("sudah ada");
    expect(produk).toHaveLength(1);
  });

  it("menambah kue dengan satuan yang dirapikan dan menolak tanpa satuan", async () => {
    const { produk, samping, panggil } = siapkan();
    const bolu = { nama: "bolu", harga: 65_000, cara_jual: "siap", stok: 2 };
    await expect(panggil("tambah_kue", bolu)).rejects.toThrow();
    await panggil("tambah_kue", { ...bolu, satuan: "Per Loyang" });
    expect(produk.find((p) => p.nama === "Bolu")?.satuan).toBe("loyang");
    expect(samping.tersimpan).toEqual(["Kue baru: Bolu, Rp65.000 per loyang"]);
  });

  it("tidak menghapus jam saat hanya hari buka yang disebut", async () => {
    const { toko, panggil } = siapkan();
    await expect(panggil("ubah_toko", { hari_buka: ["Senin"] })).rejects.toThrow("sekaligus");
    await panggil("ubah_toko", { hari_buka: ["Senin", "Selasa", "Rabu"], jam: "09.00-15.00", warna: "biru" });
    expect(toko).toMatchObject({ jam_buka: "Senin-Rabu, 09.00-15.00", warna: "biru" });
  });

  it("menyebut pesanan yang terdampak libur dan menolak hari yang salah", async () => {
    const { tutup, panggil } = siapkan();
    await expect(panggil("atur_libur", { tanggal: "2027-01-08", hari: "Sabtu", libur: true })).rejects.toThrow("Jumat");
    await expect(panggil("atur_libur", { tanggal: "2027-01-08", hari: "Jumat", libur: true })).resolves.toMatchObject({
      pesanan_di_tanggal_itu: ["JL-0008"],
    });
    expect(tutup).toEqual(["2027-01-08"]);
  });
});
