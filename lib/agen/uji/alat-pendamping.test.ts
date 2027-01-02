import { describe, expect, it } from "vitest";
import { ambilKemajuan, buatAlatPendamping } from "../alat-pendamping";
import { bacaRekening } from "../rekening";
import { isiMemori, penyimpananMemori, produkContoh, tokoContoh, type IsiMemori } from "./penyimpanan-memori";

const tokoKosong = () =>
  tokoContoh({ nama: null, slug: null, minimal_hari_pesan: null, kapasitas_harian: null, status: "persiapan" });

function siapkan(ubah: Partial<IsiMemori> = {}, ucapanPenjual: string[] = []) {
  const isi = isiMemori({ toko: tokoKosong(), pelanggan: [], ...ubah });
  const penyimpanan = penyimpananMemori(isi);
  const { alat, samping } = buatAlatPendamping(penyimpanan, isi.toko.id, ucapanPenjual);
  const panggil = (nama: string, masukan: unknown) => alat.find((a) => a.nama === nama)!.jalankan(masukan);
  return { isi, penyimpanan, samping, panggil };
}

it("menuntun dari toko kosong sampai siap dibuka", async () => {
  const { isi, penyimpanan, samping, panggil } = siapkan({ slugLain: ["dapur-rani"] });
  const kemajuan = () => ambilKemajuan(penyimpanan, isi.toko.id);
  expect(await kemajuan()).toMatchObject({ berikutnya: "nama", siap_dibuka: false });

  await panggil("simpan_profil", { nama: "dapur rani" });
  expect(isi.toko.nama).toBe("Dapur Rani");
  expect(isi.toko.slug).toBe("dapur-rani-2");
  expect((await kemajuan()).berikutnya).toBe("produk");

  await panggil("simpan_produk", { nama: "Brownies", harga: 50_000, cara_jual: "siap", stok: 4 });
  expect((await kemajuan()).berikutnya).toBe("foto");

  await panggil("lewati_langkah", { langkah: "foto" });
  expect(await kemajuan()).toMatchObject({ berikutnya: "jadwal", siap_dibuka: false });

  await panggil("simpan_jadwal", { minimal_hari_pesan: 0 });
  expect(await kemajuan()).toMatchObject({ berikutnya: "bayar", siap_dibuka: true });

  await panggil("simpan_pembayaran", { cara_bayar: "saat_ambil" });
  expect((await kemajuan()).berikutnya).toBe("aturan");

  await panggil("simpan_pengetahuan", { topik: "DP", isi: "DP 50%" });
  await panggil("lewati_langkah", { langkah: "coba" });
  expect((await kemajuan()).berikutnya).toBeNull();
  expect(isi.toko.status).toBe("persiapan");
  expect(samping.tersimpan).toContain("Brownies, Rp50.000");
});

describe("simpan_pembayaran", () => {
  const dana = { metode: "DANA", nomor: "081234567890", atas_nama: "Siti Aminah" };
  const bca = { metode: "BCA", nomor: "1234567890", atas_nama: "Budi Santoso" };

  it("menolak nomor atau nama yang belum disebut penjual", async () => {
    const tanpaNama = siapkan({}, ["dana 0812-3456-7890"]);
    await expect(tanpaNama.panggil("simpan_pembayaran", { cara_bayar: "di_muka", rekening: [dana] })).rejects.toThrow("nama");
    const nomorLain = siapkan({}, ["dana 081200000000 atas nama siti aminah"]);
    await expect(nomorLain.panggil("simpan_pembayaran", { cara_bayar: "di_muka", rekening: [dana] })).rejects.toThrow("nomor");
    expect(tanpaNama.isi.toko.cara_bayar).toBeNull();
  });

  it("menyimpan beberapa metode satu per satu dan mengganti metode yang sama", async () => {
    const { isi, panggil } = siapkan({}, ["dana 0812-3456-7890 siti aminah", "bca 1234567890 budi santoso", "eh bca 999"]);
    await panggil("simpan_pembayaran", { cara_bayar: "di_muka", rekening: [dana] });
    await panggil("simpan_pembayaran", { cara_bayar: "di_muka", rekening: [bca] });
    expect(bacaRekening(isi.toko)).toEqual([dana, bca]);
    await panggil("simpan_pembayaran", { cara_bayar: "di_muka", rekening: [{ ...bca, metode: "bca", nomor: "999" }] });
    expect(bacaRekening(isi.toko).map((r) => r.nomor)).toEqual(["081234567890", "999"]);
  });

  it("merapikan nama pemilik rekening", async () => {
    const { isi, panggil } = siapkan({}, ["dana 081234567890 siti aminah"]);
    await panggil("simpan_pembayaran", { cara_bayar: "di_muka", rekening: [{ ...dana, atas_nama: "siti aminah" }] });
    expect(isi.toko.rekening).toBe("DANA 081234567890 a.n. Siti Aminah");
  });

  it("tidak menghapus rekening saat hanya waktu bayarnya yang diganti", async () => {
    const { isi, panggil } = siapkan({}, ["dana 081234567890 siti aminah"]);
    await panggil("simpan_pembayaran", { cara_bayar: "di_muka", rekening: [dana] });
    await panggil("simpan_pembayaran", { cara_bayar: "saat_ambil" });
    expect(bacaRekening(isi.toko)).toEqual([dana]);
  });
});

describe("simpan_produk", () => {
  it("mengoreksi kue dengan nama sama tanpa menggandakan atau menghapus isinya", async () => {
    const lama = produkContoh({ stok: 7, detail_wajib: ["rasa"] });
    const { isi, panggil } = siapkan({ produk: [lama] }, ["sekotak 55rb"]);
    await panggil("simpan_produk", { nama: "brownies", harga: 55_000, cara_jual: "siap" });
    await panggil("simpan_produk", { nama: "brownies", harga: 55_000, satuan: "kotak", cara_jual: "siap" });
    await panggil("simpan_produk", { nama: "brownies", harga: 55_000, cara_jual: "siap" });
    expect(isi.produk.find((p) => p.nama === "Brownies")?.satuan).toBe("kotak");
    expect(isi.produk).toHaveLength(1);
    expect(isi.produk[0]).toMatchObject({ harga: 55_000, stok: 7, detail_wajib: ["rasa"] });
  });

  it("tidak menyimpan satuan yang ditebak model", async () => {
    const { isi, panggil } = siapkan({}, ["brownies seloyang 55rb", "bolu 65rb"]);
    const hasil = await panggil("simpan_produk", { nama: "Bolu", harga: 65_000, satuan: "loyang", cara_jual: "siap" });
    expect(isi.produk[0].satuan).toBe("");
    expect(hasil).toMatchObject({ kurang: expect.stringContaining("Bolu") });
    await panggil("simpan_produk", { nama: "Brownies", harga: 55_000, satuan: "loyang", cara_jual: "siap" });
    expect(isi.produk[1].satuan).toBe("loyang");
  });

  it("mengenali id yang ditulis model dengan awalan", async () => {
    const lama = produkContoh();
    const { isi, panggil } = siapkan({ produk: [lama] });
    await panggil("simpan_produk", { produk_id: `id ${lama.id}`, nama: "Brownies Kukus", harga: 45_000, cara_jual: "siap" });
    expect(isi.produk).toMatchObject([{ id: lama.id, nama: "Brownies Kukus", harga: 45_000 }]);
  });

  it("menolak harga janggal", async () => {
    const { isi, panggil } = siapkan();
    await expect(panggil("simpan_produk", { nama: "Brownies", harga: 50, cara_jual: "siap" })).rejects.toThrow("Rp50.000");
    expect(isi.produk).toHaveLength(0);
  });
});

it("mengganti aturan dengan topik yang sama walau beda huruf besar", async () => {
  const { isi, panggil } = siapkan();
  await panggil("simpan_pengetahuan", { topik: "DP", isi: "DP 50%" });
  await panggil("simpan_pengetahuan", { topik: "dp", isi: "DP 30%" });
  expect(isi.pengetahuan.map((p) => [p.topik, p.isi])).toEqual([["DP", "DP 30%"]]);
});

it("tidak bisa melewati langkah wajib", async () => {
  await expect(siapkan().panggil("lewati_langkah", { langkah: "jadwal" })).rejects.toThrow();
});

it.each([
  ["simpan_profil", { nama: "Baru" }],
  ["simpan_produk", { nama: "Bolu", harga: 40_000, cara_jual: "siap" }],
  ["hapus_produk", { produk_id: "x" }],
  ["simpan_jadwal", { minimal_hari_pesan: 1 }],
  ["simpan_pengetahuan", { topik: "DP", isi: "Tidak ada" }],
  ["lewati_langkah", { langkah: "foto" }],
])("%s ditolak setelah toko buka", async (nama, masukan) => {
  const { panggil } = siapkan({ toko: tokoContoh() });
  await expect(panggil(nama, masukan)).rejects.toMatchObject({ code: "toko_sudah_aktif" });
});

it("menolak simpan_pengantaran jika model mengarang ongkir yang belum disebut penjual", async () => {
  const { panggil } = siapkan({}, ["bisa diantar maksimal radius 2 km dari toko saja yah"]);
  await expect(
    panggil("simpan_pengantaran", { bisa_antar: true, ongkir: 10_000, wilayah: "Maksimal radius 2 km dari toko" }),
  ).rejects.toMatchObject({ code: "masukan_tidak_valid" });
});

it("menolak simpan_pengantaran jika batas radius/wilayah belum disebut penjual", async () => {
  const { panggil } = siapkan({}, ["bisa diantar, ongkir 10rb"]);
  await expect(panggil("simpan_pengantaran", { bisa_antar: true, ongkir: 10_000, wilayah: "" })).rejects.toMatchObject({
    code: "masukan_tidak_valid",
  });
});

it("menyimpan pengantaran jika ongkir dan batas radius sama-sama disebut penjual", async () => {
  const { isi, panggil } = siapkan({}, ["bisa diantar maksimal radius 2 km dari toko", "ongkir 10rb sama semua"]);
  await panggil("simpan_pengantaran", {
    bisa_antar: true,
    ongkir: 10_000,
    wilayah: "Maksimal radius 2 km dari toko",
  });
  expect(isi.toko).toMatchObject({ ongkir: 10_000, wilayah_antar: "Maksimal radius 2 km dari toko" });
});

it("menyimpan pengantaran gratis jika penjual menyebut gratis dan radius", async () => {
  const { isi, panggil } = siapkan({}, ["bisa diantar gratis maksimal 3 km"]);
  await panggil("simpan_pengantaran", { bisa_antar: true, ongkir: 0, wilayah: "Maksimal 3 km" });
  expect(isi.toko).toMatchObject({ ongkir: 0, wilayah_antar: "Maksimal 3 km" });
});

it("menyimpan ongkir bertingkat per radius sesuai ucapan penjual", async () => {
  const { isi, panggil } = siapkan({}, ["batas nya 2km, radius <=1km itu 10k, kalau >1km itu 20k"]);
  await panggil("simpan_pengantaran", {
    bisa_antar: true,
    wilayah: "Maksimal 2 km",
    tarif: [
      { label: "<=1 km", harga: 10_000 },
      { label: ">1-2 km", harga: 20_000 },
    ],
  });
  expect(isi.toko).toMatchObject({
    ongkir: 10_000,
    wilayah_antar: "Maksimal 2 km | Tarif: <=1 km = Rp10.000; >1-2 km = Rp20.000",
  });
});

it("menyimpan ongkir fleksibel per meter atau per km", async () => {
  const { isi, panggil } = siapkan({}, ["maksimal 3 km, ongkir 1rb per 100 meter"]);
  await panggil("simpan_pengantaran", {
    bisa_antar: true,
    wilayah: "Maksimal 3 km",
    aturan_tarif: "Rp1.000 per 100 m",
  });
  expect(isi.toko).toMatchObject({
    ongkir: 0,
    wilayah_antar: "Maksimal 3 km | Tarif: Rp1.000 per 100 m",
  });
});

it("meminta detail isi saat kue dijual per kotak tanpa deskripsi", async () => {
  const { panggil } = siapkan({}, ["Kue Black Forest 60rb per kotak"]);
  const hasil = await panggil("simpan_produk", {
    nama: "Kue Black Forest",
    harga: 60_000,
    satuan: "kotak",
    cara_jual: "preorder",
  });
  expect(hasil).toMatchObject({ kurang: expect.stringContaining("isi per kotak") });
});

it("meminta bentuk dan ukuran saat kue dijual per loyang tanpa deskripsi", async () => {
  const { panggil } = siapkan({}, ["Brownies 55rb per loyang"]);
  const hasil = await panggil("simpan_produk", {
    nama: "Brownies",
    harga: 55_000,
    satuan: "loyang",
    cara_jual: "siap",
    stok: 5,
  });
  expect(hasil).toMatchObject({ kurang: expect.stringContaining("bentuk dan ukuran loyang") });
});

it("menyimpan dan menampilkan detail isi produk saat disebut penjual", async () => {
  const { isi, panggil, samping } = siapkan({}, ["Kue Black Forest 60rb per kotak isi 5 pcs"]);
  const hasil = await panggil("simpan_produk", {
    nama: "Kue Black Forest",
    harga: 60_000,
    satuan: "kotak",
    cara_jual: "preorder",
    deskripsi: "Isi 5 pcs per kotak",
  });
  expect(hasil).not.toHaveProperty("kurang");
  expect(isi.produk[0]?.deskripsi).toBe("Isi 5 pcs per kotak");
  expect(samping.tersimpan).toContain("Kue Black Forest, Rp60.000 per kotak (Isi 5 pcs per kotak)");
});
