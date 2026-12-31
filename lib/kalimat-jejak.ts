import { rupiah, tanggalPanjang } from "./format";
import type { JejakAgen, PesananItem } from "./tipe";

type Isi = Record<string, unknown>;

function bacaIsi(nilai: unknown): Isi {
  return typeof nilai === "object" && nilai !== null ? { ...nilai } : {};
}

function teksTanggal(nilai: unknown): string {
  return typeof nilai === "string" && !Number.isNaN(Date.parse(nilai)) ? tanggalPanjang(nilai) : "tanggal ambil";
}

const ALASAN: Record<string, string> = {
  terlalu_dekat: "terlalu dekat",
  tutup: "toko tutup",
  penuh: "sudah penuh",
};

export function kalimatJejak(jejak: Pick<JejakAgen, "alat" | "masukan" | "hasil">, item: PesananItem[]): string | null {
  const masukan = bacaIsi(jejak.masukan);
  const hasil = bacaIsi(jejak.hasil);
  if ("error" in hasil) return null;

  switch (jejak.alat) {
    case "cari_produk":
      return "Mencari kue yang diminta";
    case "cek_stok": {
      const nama = item.find((i) => i.produk_id === masukan.produk_id)?.nama_produk ?? "kue";
      if (hasil.stok === null) return `Memeriksa ${nama}: dibuat setelah dipesan`;
      return `Memeriksa stok ${nama}: ${hasil.cukup ? "cukup" : `kurang, sisa ${hasil.stok}`}`;
    }
    case "cek_tanggal":
      return `Memeriksa ${teksTanggal(masukan.tanggal)}: ${hasil.bisa ? "masih bisa" : (ALASAN[String(hasil.alasan)] ?? "tidak bisa")}`;
    case "simpan_draf":
      return `Menyusun pesanan${typeof hasil.total === "number" ? `, total ${rupiah(hasil.total)}` : ""}`;
    case "ajukan_pesanan":
      return "Pembeli setuju, pesanan dikirim ke Anda";
    case "kirim_tagihan":
      return "Mengirim ulang cara bayar ke pembeli";
    case "batalkan_pesanan":
      return "Membatalkan pesanan atas permintaan pembeli";
    case "teruskan_ke_pemilik":
      return "Meneruskan chat ke Anda";
    default:
      return null;
  }
}
