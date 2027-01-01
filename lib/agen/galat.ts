export type KodeGalat =
  | "masukan_tidak_valid"
  | "tidak_ditemukan"
  | "stok_kurang"
  | "tanggal_terlalu_dekat"
  | "tanggal_tutup"
  | "tanggal_penuh"
  | "jam_tidak_bisa"
  | "jam_tidak_sah"
  | "status_tidak_sesuai"
  | "versi_berubah"
  | "versi_wajib"
  | "revisi_tertunda"
  | "kunci_berbeda"
  | "harga_berubah"
  | "antar_tidak_tersedia"
  | "toko_sudah_aktif";

export class GalatAlat extends Error {
  constructor(
    readonly code: KodeGalat,
    message: string,
  ) {
    super(message);
    this.name = "GalatAlat";
  }
}
