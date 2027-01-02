import { describe, expect, it } from "vitest";
import { pesanLangsung } from "../pesan-langsung";
import { isiMemori, penyimpananMemori, produkContoh, tokoContoh } from "./penyimpanan-memori";

const SEKARANG = new Date("2027-01-04T10:00:00+07:00");

function siapkan(toko = tokoContoh()) {
  const isi = isiMemori({
    toko,
    produk: [
      produkContoh({ id: "brownies", nama: "Brownies", harga: 55_000, stok: 3 }),
      produkContoh({ id: "ultah", nama: "Kue Ulang Tahun", harga: 150_000, cara_jual: "preorder", detail_wajib: ["rasa"] }),
    ],
  });
  const pesan = (item: { produk_id: string; jumlah: number; detail?: { nama: string; isi: string }[] }[]) => {
    const total = item.reduce(
      (jumlah, i) => jumlah + (isi.produk.find((p) => p.id === i.produk_id)?.harga ?? 0) * i.jumlah,
      0,
    );
    return pesanLangsung(
      { penyimpanan: penyimpananMemori(isi), sekarang: SEKARANG },
      {
        pelangganId: isi.pelanggan[0].id,
        kunci: "uji-pesan-langsung",
        item: item.map((i) => ({ detail: [], ...i })),
        tanggal_ambil: "2027-01-12",
        jam_ambil: "13:00",
        cara_terima: "ambil",
        total_dikonfirmasi: total,
      },
    );
  };
  return { isi, pesan };
}

describe("pesanLangsung", () => {
  it("mengajukan beberapa kue sekaligus dengan total dari database", async () => {
    const { isi, pesan } = siapkan();
    const hasil = await pesan([
      { produk_id: "brownies", jumlah: 2 },
      { produk_id: "ultah", jumlah: 1, detail: [{ nama: "rasa", isi: "cokelat" }] },
    ]);
    expect(isi.pesanan).toHaveLength(1);
    expect(isi.pesanan[0]).toMatchObject({ status: "menunggu", total: 260_000 });
    expect(hasil.balasan).toContain("Rp260.000");
    expect(hasil.ringkasan).toContain("Diambil: Selasa, 12 Januari 2027, 13.00 WIB");
    expect(hasil.ringkasan).toContain("1x Kue Ulang Tahun (rasa: cokelat)");
  });

  it("mengajukan pesanan di muka tanpa mengirim tagihan sebelum penjual menerima", async () => {
    const { pesan } = siapkan(tokoContoh({ cara_bayar: "di_muka", qris_url: "https://uji/qris.png", nama_penerima: "Rani" }));
    const hasil = await pesan([{ produk_id: "brownies", jumlah: 1 }]);
    expect(hasil.kejadian).toBe("pesanan_baru");
    expect(hasil.fotoUrl).toBeUndefined();
    expect(hasil.balasan).toContain("Rp55.000");
  });

  it("menolak stok kurang dan detail kosong tanpa mengajukan pesanan", async () => {
    const { isi, pesan } = siapkan();
    await expect(pesan([{ produk_id: "brownies", jumlah: 4 }])).rejects.toMatchObject({ code: "stok_kurang" });
    await expect(pesan([{ produk_id: "ultah", jumlah: 1 }])).rejects.toMatchObject({ code: "masukan_tidak_valid" });
    expect(isi.pesanan.filter((p) => p.status === "menunggu")).toHaveLength(0);
  });
});
