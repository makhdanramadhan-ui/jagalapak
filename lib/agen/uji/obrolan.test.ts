import { afterEach, expect, it, vi } from "vitest";
import type { Kantor } from "../kantor";
import type { Penyedia } from "../model";
import { bacaObrolan, kirimObrolan, mundurLangkah, TerlaluSering, ulangObrolan } from "../obrolan";
import { isiMemori, penyimpananMemori, tokoContoh } from "./penyimpanan-memori";

const penyedia: Penyedia[] = [{ nama: "tiruan", url: "https://model.uji", kunci: "k", model: "m", simpanJejakPikir: false }];

function siapkan() {
  const isi = isiMemori({ toko: tokoContoh({ nama: null, slug: null, status: "persiapan" }), pelanggan: [] });
  return { isi, penyimpanan: penyimpananMemori(isi) };
}

const kantor = {} as Kantor;

function balasanModel(content: string) {
  return vi.fn(async () => Response.json({ choices: [{ message: { content } }] }));
}

afterEach(() => vi.unstubAllGlobals());

it("menyapa penjual baru tanpa menyimpan sapaannya", async () => {
  const { isi, penyimpanan } = siapkan();
  const { pesan, kemajuan } = await bacaObrolan(penyimpanan, isi.toko.id);
  expect(pesan).toMatchObject([{ dari: "agen", isi: expect.stringContaining("Nama usahanya apa?") }]);
  expect(kemajuan.berikutnya).toBe("nama");
  expect(isi.pesanPendamping).toHaveLength(0);
});

it("menyimpan pesan penjual dan balasan sesuai urutan", async () => {
  const { isi, penyimpanan } = siapkan();
  vi.stubGlobal("fetch", balasanModel("Boleh, Kak. Nama usahanya apa?"));
  const { pesan } = await kirimObrolan({ penyimpanan, penyedia, kantor }, { tokoId: isi.toko.id, pesan: "halo" });
  expect(pesan.map((p) => [p.dari, p.isi]).slice(1)).toEqual([
    ["penjual", "halo"],
    ["agen", "Boleh, Kak. Nama usahanya apa?"],
  ]);
});

it("menolak pesan kesebelas dalam semenit tanpa memanggil model", async () => {
  const { isi, penyimpanan } = siapkan();
  const model = balasanModel("Baik, Kak.");
  vi.stubGlobal("fetch", model);
  const kirim = () => kirimObrolan({ penyimpanan, penyedia, kantor }, { tokoId: isi.toko.id, pesan: "halo" });
  for (let i = 0; i < 10; i += 1) await kirim();
  await expect(kirim()).rejects.toBeInstanceOf(TerlaluSering);
  expect(model).toHaveBeenCalledTimes(10);
  expect(isi.pesanPendamping).toHaveLength(20);
});

it("mengulang persiapan toko dari awal dan memulai riwayat baru", async () => {
  const { isi, penyimpanan } = siapkan();
  await penyimpanan.ubahToko(isi.toko.id, { nama: "Toko Lama", slug: "toko-lama", warna: "ungu" });
  vi.stubGlobal("fetch", balasanModel("Siap Kak."));
  await kirimObrolan({ penyimpanan, penyedia, kantor }, { tokoId: isi.toko.id, pesan: "halo" });

  const hasil = await ulangObrolan(penyimpanan, isi.toko.id);
  expect(isi.toko.nama).toBeNull();
  expect(isi.toko.warna).toBe("cokelat");
  expect(hasil.kemajuan.berikutnya).toBe("nama");
  expect(hasil.pesan).toHaveLength(1);
  expect(hasil.pesan[0].isi).toContain("AI Builder Kuelola");
});

it("pindah ke langkah yang sudah dicapai tanpa menghapus data dan menolak loncat ke langkah belum tercapai", async () => {
  const { isi, penyimpanan } = siapkan();
  await penyimpanan.ubahToko(isi.toko.id, {
    nama: "Kue A",
    slug: "kue-a",
    jam_buka: "Setiap hari, 08.00-17.00",
    minimal_hari_pesan: 1,
    langkah_dilewati: ["foto"],
  });
  await penyimpanan.simpanProduk(isi.toko.id, null, {
    nama: "Brownies",
    deskripsi: "",
    harga: 50_000,
    satuan: "kotak",
    cara_jual: "siap",
    stok: 5,
    detail_wajib: [],
  });

  // Saat ini berada di langkah 5 (bayar): boleh mundur ke 4 (jadwal) lalu balik ke 5 (bayar), dilarang loncat ke 6 (aturan)
  const hasilJadwal = await mundurLangkah(penyimpanan, isi.toko.id, "jadwal");
  expect(isi.toko.jam_buka).toBe("Setiap hari, 08.00-17.00");
  expect(hasilJadwal.kemajuan.berikutnya).toBe("bayar");
  expect(hasilJadwal.pesan.at(-1)?.dari).toBe("agen");
  expect(hasilJadwal.pesan.at(-1)?.pilihan).toContain("Setiap hari");

  const balikBayar = await mundurLangkah(penyimpanan, isi.toko.id, "bayar");
  expect(balikBayar.pesan.at(-1)?.pilihan).toContain("Bayar di muka");

  await expect(mundurLangkah(penyimpanan, isi.toko.id, "aturan")).rejects.toMatchObject({
    code: "masukan_tidak_valid",
  });
});
