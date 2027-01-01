import type { BuktiBayar, Pengetahuan, Percakapan, Pesanan, PesananItem, Produk, Ringkasan, TanggalTutup, Toko } from "@/lib/tipe";
import type { IsiProduk } from "./penyimpanan";

export type PesananToko = Pesanan & {
  pelanggan: { nama: string | null };
  item: Pick<PesananItem, "nama_produk" | "jumlah" | "detail">[];
  bukti: Pick<BuktiBayar, "status" | "temuan">[];
};

export type PerubahanProfil = Partial<
  Pick<
    Toko,
    "deskripsi" | "alamat" | "jam_buka" | "gaya_bahasa" | "warna" | "kapasitas_harian" | "ongkir" | "wilayah_antar"
  > & { nama: string; minimal_hari_pesan: number }
>;

export interface Kantor {
  toko(): Promise<Toko>;
  produk(): Promise<Produk[]>;
  aturan(): Promise<Pengetahuan[]>;
  tanggalTutup(): Promise<TanggalTutup[]>;
  pesanan(): Promise<PesananToko[]>;
  penjualan(dari: string, sampai: string): Promise<Ringkasan>;
  chatPerluDibalas(): Promise<Percakapan[]>;

  ubahToko(isi: PerubahanProfil): Promise<Toko>;
  tambahProduk(isi: IsiProduk): Promise<Produk>;
  ubahProduk(id: string, isi: Partial<IsiProduk & Pick<Produk, "aktif">>): Promise<Produk>;
  simpanAturan(topik: string, isi: string): Promise<Pengetahuan>;
  hapusAturan(id: string): Promise<unknown>;
  tutupTanggal(tanggal: string): Promise<unknown>;
  bukaTanggal(tanggal: string): Promise<unknown>;
  terima(pesananId: string, versi: number): Promise<unknown>;
  tolak(pesananId: string, versi: number, alasan: string): Promise<unknown>;
  siapkan(pesananId: string, versi: number): Promise<unknown>;
  selesaikan(pesananId: string, versi: number): Promise<unknown>;
}
