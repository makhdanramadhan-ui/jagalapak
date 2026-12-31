import { describe, expect, it } from "vitest";
import { ambilKemajuan, buatAlatPendamping } from "../alat-pendamping";
import { isiMemori, penyimpananMemori, produkContoh, tokoContoh, type IsiMemori } from "./penyimpanan-memori";

const tokoKosong = () =>
  tokoContoh({ nama: null, slug: null, minimal_hari_pesan: null, kapasitas_harian: null, status: "persiapan" });

function siapkan(ubah: Partial<IsiMemori> = {}) {
  const isi = isiMemori({ toko: tokoKosong(), pelanggan: [], ...ubah });
  const penyimpanan = penyimpananMemori(isi);
  const { alat, samping } = buatAlatPendamping(penyimpanan, isi.toko.id);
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
  expect(await kemajuan()).toMatchObject({ berikutnya: "aturan", siap_dibuka: true });

  await panggil("simpan_pengetahuan", { topik: "DP", isi: "DP 50%" });
  await panggil("lewati_langkah", { langkah: "coba" });
  expect((await kemajuan()).berikutnya).toBeNull();
  expect(isi.toko.status).toBe("persiapan");
  expect(samping.tersimpan).toContain("Brownies, Rp50.000");
});

describe("simpan_produk", () => {
  it("mengoreksi kue dengan nama sama tanpa menggandakan atau menghapus isinya", async () => {
    const lama = produkContoh({ stok: 7, detail_wajib: ["rasa"] });
    const { isi, panggil } = siapkan({ produk: [lama] });
    await panggil("simpan_produk", { nama: "brownies", harga: 55_000, cara_jual: "siap" });
    expect(isi.produk).toHaveLength(1);
    expect(isi.produk[0]).toMatchObject({ harga: 55_000, stok: 7, detail_wajib: ["rasa"] });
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
