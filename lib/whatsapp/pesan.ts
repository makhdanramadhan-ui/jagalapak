import { rupiah, tanggalPanjang } from "@/lib/format";
import type { Pesanan, PesananItem } from "@/lib/tipe";

export type PesananUntukPesan = Pesanan & { item: PesananItem[]; toko: { nama: string } };

export function tulisNota(pesanan: PesananUntukPesan, appUrl: string): string {
  const item = pesanan.item.map((i) => {
    const detail = Object.values(i.detail).join(", ");
    return `${i.jumlah}x ${i.nama_produk}${detail ? ` (${detail})` : ""}: ${rupiah(i.harga_satuan * i.jumlah)}`;
  });
  return [
    `Pesanan ${pesanan.kode} sudah diterima ${pesanan.toko.nama}. Terima kasih, Kak!`,
    "",
    ...item,
    `Total: ${rupiah(pesanan.total)}`,
    `Diambil: ${tanggalPanjang(pesanan.tanggal_ambil)}`,
    "",
    `Nota: ${appUrl}/nota/${pesanan.token_nota}`,
  ].join("\n");
}

export function tulisPenolakan(pesanan: PesananUntukPesan): string {
  return `Maaf Kak, pesanan ${pesanan.kode} belum bisa diterima ${pesanan.toko.nama}. Alasannya: ${pesanan.alasan_tolak}. Kalau mau ganti kue atau tanggal, tulis saja di sini ya.`;
}
