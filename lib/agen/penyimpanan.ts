import type {
  BuktiBayar,
  JejakAgen,
  Pelanggan,
  Pembayaran,
  Pengetahuan,
  Pesan,
  Pesanan,
  PesananItem,
  PesanPendamping,
  Produk,
  Toko,
} from "@/lib/tipe";
import type { Jadwal } from "./tanggal";

export type PesananBerisi = Pesanan & {
  item: PesananItem[];
  bukti: Pick<BuktiBayar, "status">[];
  pembayaran?: Pembayaran | null;
};
export type ItemBaru = Omit<PesananItem, "id" | "pesanan_id">;
export type WaktuDanCaraTerima = Pick<
  Pesanan,
  "tanggal_ambil" | "jam_ambil" | "cara_terima" | "alamat_antar" | "ongkir"
>;
export type DrafBaru = Pick<Pesanan, "toko_id" | "pelanggan_id" | "total" | "catatan"> & WaktuDanCaraTerima & {
  item: ItemBaru[];
};
export type IsiProduk = Pick<Produk, "nama" | "deskripsi" | "harga" | "satuan" | "cara_jual" | "stok" | "detail_wajib">;
export type PerubahanToko = Partial<Omit<Toko, "id" | "pemilik_id" | "status">>;
export type JejakBaru = Omit<JejakAgen, "id" | "dibuat_pada">;
export type PesanPendampingBaru = Omit<PesanPendamping, "id" | "dibuat_pada">;

export interface Penyimpanan {
  ambilToko(tokoId: string): Promise<Toko>;
  ambilPelanggan(pelangganId: string): Promise<Pelanggan>;
  produkAktif(tokoId: string): Promise<Produk[]>;
  daftarPengetahuan(tokoId: string): Promise<Pengetahuan[]>;
  jadwal(tokoId: string, dari: string, sampai: string): Promise<Jadwal>;

  riwayatPelanggan(pelangganId: string, batas: number): Promise<Pesan[]>;
  hitungPesanMasuk(pelangganId: string, sejak: string): Promise<number>;
  pesananPelanggan(pelangganId: string, batas: number): Promise<PesananBerisi[]>;
  simpanDraf(draf: DrafBaru): Promise<PesananBerisi>;
  ajukanPesanan(pesananId: string, versi: number): Promise<PesananBerisi>;
  tandaiPerluDibalas(pelangganId: string): Promise<void>;

  riwayatPendamping(tokoId: string, batas: number): Promise<PesanPendamping[]>;
  simpanPesanPendamping(pesan: PesanPendampingBaru): Promise<void>;
  pakaiKuota(kunci: string, batas: number, jendelaDetik: number): Promise<boolean>;
  adaPesananUji(tokoId: string): Promise<boolean>;
  slugTerpakai(slug: string, tokoId: string): Promise<boolean>;
  ubahToko(tokoId: string, perubahan: PerubahanToko): Promise<Toko>;
  simpanProduk(tokoId: string, produkId: string | null, isi: IsiProduk): Promise<Produk>;
  nonaktifkanProduk(tokoId: string, produkId: string): Promise<void>;
  simpanPengetahuan(tokoId: string, topik: string, isi: string): Promise<Pengetahuan>;
  hapusPengetahuan(tokoId: string, id: string): Promise<void>;

  catatJejak(jejak: JejakBaru): Promise<void>;
}
