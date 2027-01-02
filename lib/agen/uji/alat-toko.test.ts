import { describe, expect, it } from "vitest";
import { buatAlatToko } from "../alat-toko";
import { hariDari } from "../hari-buka";
import { isiMemori, pelangganContoh, penyimpananMemori, pesananContoh, produkContoh, tokoContoh, type IsiMemori } from "./penyimpanan-memori";

const HARI_INI = "2027-01-04";
const TERIMA = { jam_ambil: "10:00", cara_terima: "ambil" };
const brownies = produkContoh({ id: "brownies" });
const ultah = produkContoh({
  id: "ultah",
  nama: "Kue Ulang Tahun",
  harga: 150_000,
  cara_jual: "preorder",
  stok: 0,
  detail_wajib: ["rasa", "tulisan"],
});
const kueTokoLain = produkContoh({ id: "bolu", nama: "Bolu", toko_id: "toko-b" });
const detail = [
  { nama: "Rasa", isi: "cokelat" },
  { nama: "tulisan", isi: "Selamat Rani" },
];

function siapkan(ubah: Partial<IsiMemori> = {}) {
  const isi = isiMemori({ produk: [{ ...brownies }, { ...ultah }, { ...kueTokoLain }], ...ubah });
  const sesi = () => {
    const { alat, samping } = buatAlatToko({
      penyimpanan: penyimpananMemori(isi),
      toko: isi.toko,
      pelanggan: isi.pelanggan[0],
      hariIni: HARI_INI,
      jamSekarang: "09:00",
    });
    const panggil = (nama: string, masukan: Record<string, unknown>) => {
      const hari = Object.fromEntries(
        [["tanggal", "hari"], ["tanggal_ambil", "hari_ambil"]]
          .filter(([kunci]) => typeof masukan[kunci] === "string")
          .map(([kunci, nama]) => [nama, hariDari(String(masukan[kunci]))]),
      );
      return alat.find((a) => a.nama === nama)!.jalankan({ ...hari, ...(nama === "simpan_draf" && TERIMA), ...masukan });
    };
    return { panggil, samping, nama: alat.map((a) => a.nama) };
  };
  return { isi, sesi };
}

const preorderDisetujui = (tanggal: string, pelanggan_id = "orang-lain") =>
  pesananContoh({
    pelanggan_id,
    status: "disetujui",
    tanggal_ambil: tanggal,
    item: [
      { id: "i", pesanan_id: "p", produk_id: "ultah", nama_produk: "Kue", harga_satuan: 1, cara_jual: "preorder", jumlah: 1, detail: {} },
    ],
  });

describe("simpan_draf", () => {
  it("menghitung total dari harga database dan memakai nama detail milik toko", async () => {
    const { isi, sesi } = siapkan();
    await sesi().panggil("simpan_draf", {
      item: [
        { produk_id: "brownies", jumlah: 3, harga: 1 },
        { produk_id: "ultah", jumlah: 1, detail },
      ],
      tanggal_ambil: "2027-01-09",
    });
    expect(isi.pesanan).toHaveLength(1);
    expect(isi.pesanan[0].total).toBe(300_000);
    expect(isi.pesanan[0].item[1].detail).toEqual({ rasa: "cokelat", tulisan: "Selamat Rani" });
  });

  it("mengganti draf yang sudah ada", async () => {
    const { isi, sesi } = siapkan();
    for (const jumlah of [3, 1]) {
      await sesi().panggil("simpan_draf", { item: [{ produk_id: "brownies", jumlah }], tanggal_ambil: HARI_INI });
    }
    expect(isi.pesanan.map((p) => p.total)).toEqual([50_000]);
  });

  it.each([
    ["detail wajib kurang", [{ produk_id: "ultah", jumlah: 1, detail: [detail[0]] }], "2027-01-09", "masukan_tidak_valid"],
    ["stok kurang", [{ produk_id: "brownies", jumlah: 6 }], "2027-01-09", "stok_kurang"],
    ["stok kurang dari dua baris", [{ produk_id: "brownies", jumlah: 3 }, { produk_id: "brownies", jumlah: 3 }], "2027-01-09", "stok_kurang"],
    ["kue toko lain", [{ produk_id: "bolu", jumlah: 1 }], "2027-01-09", "tidak_ditemukan"],
    ["preorder terlalu dekat", [{ produk_id: "ultah", jumlah: 1, detail }], "2027-01-05", "tanggal_terlalu_dekat"],
    ["tanggal lewat", [{ produk_id: "brownies", jumlah: 1 }], "2027-01-03", "tanggal_terlalu_dekat"],
    ["toko tutup", [{ produk_id: "brownies", jumlah: 1 }], "2027-01-10", "tanggal_tutup"],
    ["tanggal penuh", [{ produk_id: "ultah", jumlah: 1, detail }], "2027-01-08", "tanggal_penuh"],
  ])("menolak %s", async (_, item, tanggal_ambil, code) => {
    const { isi, sesi } = siapkan({
      tanggalTutup: ["2027-01-10"],
      pesanan: [preorderDisetujui("2027-01-08"), preorderDisetujui("2027-01-08")],
    });
    await expect(sesi().panggil("simpan_draf", { item, tanggal_ambil })).rejects.toMatchObject({ code });
    expect(isi.pesanan).toHaveLength(2);
  });

  it.each([0, -1, 1.5, 1_000_000])("menolak jumlah %s", async (jumlah) => {
    const { sesi } = siapkan();
    await expect(
      sesi().panggil("simpan_draf", { item: [{ produk_id: "brownies", jumlah }], tanggal_ambil: HARI_INI }),
    ).rejects.toThrow();
  });
});

describe("jam dan pengantaran", () => {
  const draf = { item: [{ produk_id: "brownies", jumlah: 1 }], tanggal_ambil: HARI_INI };
  const alamat = { cara_terima: "antar", alamat_antar: "Jalan Mawar 3" };

  it.each([
    ["sebelum buka", { jam_ambil: "07:30" }],
    ["setelah tutup", { jam_ambil: "17:01" }],
    ["sudah lewat hari ini", { jam_ambil: "09:00" }],
  ])("menolak jam %s", async (_, jam) => {
    const { isi, sesi } = siapkan();
    await expect(sesi().panggil("simpan_draf", { ...draf, ...jam })).rejects.toMatchObject({ code: "jam_tidak_bisa" });
    expect(isi.pesanan).toHaveLength(0);
  });

  it("menambahkan ongkir toko ke total dan menyimpan alamatnya", async () => {
    const { isi, sesi } = siapkan({ toko: tokoContoh({ ongkir: 10_000 }) });
    await sesi().panggil("simpan_draf", { ...draf, ...alamat, jam_ambil: "17:00" });
    expect(isi.pesanan[0]).toMatchObject({ total: 60_000, ongkir: 10_000, jam_ambil: "17:00", alamat_antar: "Jalan Mawar 3" });
  });

  it("menolak antar tanpa alamat atau dari toko yang tidak mengantar", async () => {
    await expect(siapkan().sesi().panggil("simpan_draf", { ...draf, ...alamat })).rejects.toThrow("tidak mengantar");
    const { sesi } = siapkan({ toko: tokoContoh({ ongkir: 0 }) });
    await expect(sesi().panggil("simpan_draf", { ...draf, cara_terima: "antar" })).rejects.toThrow("alamat");
  });

  it("meminta persetujuan lagi setelah jamnya diganti", async () => {
    const { isi, sesi } = siapkan();
    await sesi().panggil("simpan_draf", draf);
    const ganti = sesi();
    await ganti.panggil("simpan_draf", { ...draf, jam_ambil: "13:00" });
    await expect(ganti.panggil("ajukan_pesanan", { pesanan_id: isi.pesanan[0].id })).rejects.toMatchObject({
      code: "status_tidak_sesuai",
    });
  });

  it("tidak mengajukan draf lama yang belum punya jam", async () => {
    const lama = pesananContoh({ jam_ambil: null, item: [] });
    const { sesi } = siapkan({ pesanan: [lama] });
    await expect(sesi().panggil("ajukan_pesanan", { pesanan_id: lama.id })).rejects.toThrow("jamnya");
  });
});

describe("cek_tanggal", () => {
  it("menawarkan tanggal bebas terdekat setelah tanggal penuh dan tutup", async () => {
    const { sesi } = siapkan({
      tanggalTutup: ["2027-01-09"],
      pesanan: [preorderDisetujui("2027-01-08"), preorderDisetujui("2027-01-08")],
    });
    await expect(sesi().panggil("cek_tanggal", { tanggal: "2027-01-08", produk_id: ["ultah"] })).resolves.toEqual({
      bisa: false,
      alasan: "penuh",
      tanggal_terdekat: "2027-01-11",
    });
  });

  it("tidak menghitung pesanan percobaan ke kapasitas", async () => {
    const { sesi } = siapkan({
      pelanggan: [pelangganContoh(), pelangganContoh({ id: "penguji", kanal: "uji" })],
      pesanan: [preorderDisetujui("2027-01-08", "penguji"), preorderDisetujui("2027-01-08", "penguji")],
    });
    await expect(sesi().panggil("cek_tanggal", { tanggal: "2027-01-08", produk_id: ["ultah"] })).resolves.toMatchObject({
      bisa: true,
    });
  });

  it("menolak hari yang tidak cocok dengan tanggalnya", async () => {
    const { isi, sesi } = siapkan();
    const salah = { item: [{ produk_id: "brownies", jumlah: 1 }], tanggal_ambil: "2027-01-07", hari_ambil: "Sabtu" };
    await expect(sesi().panggil("simpan_draf", salah)).rejects.toThrow("Kamis");
    expect(isi.pesanan).toHaveLength(0);
  });

  it("menolak tanggal yang tidak ada", async () => {
    const { sesi } = siapkan();
    await expect(sesi().panggil("cek_tanggal", { tanggal: "2027-02-30", produk_id: ["ultah"] })).rejects.toThrow();
  });
});

describe("ajukan dan batalkan", () => {
  const draf = { item: [{ produk_id: "brownies", jumlah: 2 }], tanggal_ambil: HARI_INI };

  it("tidak bisa mengajukan draf yang belum dibaca pelanggan", async () => {
    const { isi, sesi } = siapkan();
    const pertama = sesi();
    await pertama.panggil("simpan_draf", draf);
    const pesanan_id = isi.pesanan[0].id;
    await expect(pertama.panggil("ajukan_pesanan", { pesanan_id })).rejects.toMatchObject({ code: "status_tidak_sesuai" });
    expect(isi.pesanan[0].status).toBe("draf");

    await sesi().panggil("ajukan_pesanan", { pesanan_id });
    expect(isi.pesanan[0].status).toBe("menunggu");
  });

  it("menerima draf yang disimpan ulang tanpa perubahan, tetapi tidak yang berubah", async () => {
    const { isi, sesi } = siapkan();
    await sesi().panggil("simpan_draf", draf);
    const pesanan_id = isi.pesanan[0].id;

    const berubah = sesi();
    await berubah.panggil("simpan_draf", { ...draf, item: [{ produk_id: "brownies", jumlah: 3 }] });
    await expect(berubah.panggil("ajukan_pesanan", { pesanan_id })).rejects.toMatchObject({ code: "status_tidak_sesuai" });

    const sama = sesi();
    await sama.panggil("simpan_draf", { ...draf, item: [{ produk_id: "Brownies", jumlah: 3 }], catatan: "jangan manis" });
    await sama.panggil("ajukan_pesanan", { pesanan_id: isi.pesanan[0].kode });
    expect(isi.pesanan[0]).toMatchObject({ status: "menunggu", total: 150_000, catatan: "jangan manis" });
  });

  it("memeriksa ulang stok saat diajukan", async () => {
    const { isi, sesi } = siapkan();
    await sesi().panggil("simpan_draf", draf);
    isi.produk[0].stok = 1;
    await expect(sesi().panggil("ajukan_pesanan", { pesanan_id: isi.pesanan[0].id })).rejects.toMatchObject({
      code: "stok_kurang",
    });
  });

  it("tidak menyentuh pesanan pelanggan lain", async () => {
    const milikLain = pesananContoh({ pelanggan_id: "orang-lain", status: "menunggu" });
    const { sesi } = siapkan({ pesanan: [milikLain] });
    await expect(sesi().panggil("batalkan_pesanan", { kode: milikLain.kode, versi: 1 })).rejects.toMatchObject({
      code: "tidak_ditemukan",
    });
    expect(milikLain.status).toBe("menunggu");
  });

  it("mengajukan pembatalan pesanan disetujui menjadi kasus penjual", async () => {
    const pesanan = pesananContoh({ status: "disetujui" });
    const { isi, sesi } = siapkan({ pesanan: [pesanan] });
    const hasil = await sesi().panggil("batalkan_pesanan", { kode: pesanan.kode, versi: 1 });
    expect(hasil).toMatchObject({ kasus: true, langsung: false });
    expect(pesanan.status).toBe("disetujui");
    expect(isi.kasus).toHaveLength(1);
  });
});

it("hanya menyediakan alat yang ada di kontrak", () => {
  const { sesi } = siapkan({ toko: tokoContoh() });
  expect(sesi().nama).toEqual([
    "cari_produk",
    "cek_stok",
    "cek_tanggal",
    "simpan_draf",
    "ajukan_pesanan",
    "kirim_tagihan",
    "usul_revisi",
    "jawab_revisi",
    "batalkan_pesanan",
    "teruskan_ke_pemilik",
  ]);
});
