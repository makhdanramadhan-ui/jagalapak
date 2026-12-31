import { rupiah, waktuTerima } from "@/lib/format";
import type { BuktiBayar, Pesanan, PesananItem } from "@/lib/tipe";

export type PesananUntukPesan = Pesanan & {
  item: PesananItem[];
  bukti: Pick<BuktiBayar, "status">[];
  toko: { nama: string };
};

const dibayar = ({ bukti }: PesananUntukPesan) => bukti.some((b) => b.status !== "tidak_cocok");

export function tulisNota(pesanan: PesananUntukPesan, appUrl: string): string {
  const item = pesanan.item.map((i) => {
    const detail = Object.values(i.detail).join(", ");
    return `${i.jumlah}x ${i.nama_produk}${detail ? ` (${detail})` : ""}: ${rupiah(i.harga_satuan * i.jumlah)}`;
  });
  return [
    `Pesanan ${pesanan.kode} sudah diterima ${pesanan.toko.nama}. Terima kasih, Kak!`,
    "",
    ...item,
    ...(pesanan.ongkir > 0 ? [`Ongkir: ${rupiah(pesanan.ongkir)}`] : []),
    `Total: ${rupiah(pesanan.total)}${dibayar(pesanan) ? ", lunas" : ""}`,
    `${pesanan.alamat_antar ? "Diantar" : "Diambil"}: ${waktuTerima(pesanan)}`,
    ...(pesanan.alamat_antar ? [`Alamat: ${pesanan.alamat_antar}`] : []),
    "",
    `Nota: ${appUrl}/nota/${pesanan.token_nota}`,
  ].join("\n");
}

export function tulisPenolakan(pesanan: PesananUntukPesan): string {
  const lanjutan = dibayar(pesanan)
    ? "Owner akan menghubungi Kakak di chat ini soal pengembalian uangnya."
    : "Kalau mau ganti kue atau tanggal, tulis saja di sini ya.";
  return `Maaf Kak, pesanan ${pesanan.kode} belum bisa diterima ${pesanan.toko.nama}. Alasannya: ${pesanan.alasan_tolak}. ${lanjutan}`;
}
