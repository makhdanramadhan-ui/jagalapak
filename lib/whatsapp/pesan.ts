import { tujuanBayar } from "@/lib/agen/tagihan";
import { rupiah, waktuTerima } from "@/lib/format";
import type { BuktiBayar, Pesanan, PesananItem, Toko } from "@/lib/tipe";

export type PesananUntukPesan = Pesanan & {
  token_nota: string;
  item: PesananItem[];
  bukti: Pick<BuktiBayar, "status">[];
  toko: Pick<Toko, "alamat" | "qris_url" | "rekening" | "nama_penerima"> & { nama: string };
};

const dibayar = ({ bukti }: PesananUntukPesan) => bukti.some((b) => b.status !== "tidak_cocok");

function tulisTerima(pesanan: PesananUntukPesan): string {
  const waktu = waktuTerima(pesanan);
  if (pesanan.alamat_antar) return `Kuenya akan diantar hari ${waktu}, ke ${pesanan.alamat_antar}.`;
  const tempat = pesanan.toko.alamat ? ` di ${pesanan.toko.alamat}` : "";
  return `Kuenya bisa diambil hari ${waktu}${tempat}.`;
}

export function tulisNota(pesanan: PesananUntukPesan, appUrl: string): string {
  const item = pesanan.item.map((i) => {
    const detail = Object.values(i.detail).join(", ");
    return `${i.jumlah}x ${i.nama_produk}${detail ? ` (${detail})` : ""}: ${rupiah(i.harga_satuan * i.jumlah)}`;
  });
  const lunas = dibayar(pesanan);
  return [
    `Kabar baik, Kak! ${lunas ? "Uangnya sudah masuk dan pesanan" : "Pesanan"} ${pesanan.kode} sudah diterima owner ${pesanan.toko.nama}.`,
    "",
    tulisTerima(pesanan),
    "",
    ...item,
    ...(pesanan.ongkir > 0 ? [`Ongkir: ${rupiah(pesanan.ongkir)}`] : []),
    `Total: ${rupiah(pesanan.total)}${lunas ? ", lunas" : ""}`,
    "",
    `Nota: ${appUrl}/nota/${pesanan.token_nota}`,
    "Terima kasih, Kak!",
  ].join("\n");
}

export function tulisUangBelumMasuk(pesanan: PesananUntukPesan): string {
  return [
    `Maaf Kak, owner ${pesanan.toko.nama} sudah mengecek, tapi uang ${rupiah(pesanan.total)} untuk pesanan ${pesanan.kode} belum masuk.`,
    "",
    "Boleh dicek lagi di riwayat transaksi Kakak, apakah statusnya berhasil, nominalnya pas, dan tujuannya benar:",
    ...tujuanBayar(pesanan.toko).map((tujuan) => `- ${tujuan}`),
    "",
    "Kalau sudah, kirim lagi foto buktinya di sini ya. Pesanannya masih saya simpan.",
  ].join("\n");
}

export function tulisPenolakan(pesanan: PesananUntukPesan): string {
  const lanjutan = dibayar(pesanan)
    ? "Owner akan menghubungi Kakak di chat ini soal pengembalian uangnya."
    : "Kalau mau ganti kue atau tanggal, tulis saja di sini ya.";
  return `Maaf Kak, pesanan ${pesanan.kode} belum bisa diterima ${pesanan.toko.nama}. Alasannya: ${pesanan.alasan_tolak}. ${lanjutan}`;
}

export function tulisKedaluwarsa(pesanan: PesananUntukPesan): string {
  return `Kak, pesanan ${pesanan.kode} di ${pesanan.toko.nama} batal otomatis karena belum ada bukti pembayaran. Kalau Kakak sudah telanjur bayar, kirim foto buktinya di sini, nanti owner yang mengecek. Kalau masih mau kuenya, tulis saja mau pesan lagi ya.`;
}
