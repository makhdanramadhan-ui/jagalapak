import { GalatAlat, type KodeGalat } from "@/lib/agen/galat";

const GALAT = {
  masukan_tidak_valid: { status: 400, message: "Isiannya belum lengkap atau belum benar. Coba periksa lagi." },
  versi_wajib: { status: 400, message: "Sertakan versi pesanan yang sedang dilihat." },
  kunci_wajib: { status: 400, message: "Permintaan ini memerlukan Idempotency-Key." },
  belum_login: { status: 401, message: "Masuk dulu supaya bisa melanjutkan." },
  asal_ditolak: { status: 403, message: "Permintaan ini berasal dari alamat yang tidak diizinkan." },
  tidak_ditemukan: { status: 404, message: "Yang dicari tidak ada atau sudah dihapus." },
  versi_berubah: { status: 409, message: "Pesanan sudah berubah. Buka rincian terbaru lalu konfirmasi lagi." },
  revisi_tertunda: { status: 409, message: "Ada usulan perubahan yang menunggu konfirmasi pembeli." },
  kunci_berbeda: { status: 409, message: "Kunci permintaan ini sudah dipakai untuk isi yang berbeda." },
  stok_kurang: { status: 409, message: "Stok kuenya tidak cukup. Tambah stoknya dulu, atau tolak pesanan ini." },
  harga_berubah: { status: 409, message: "Harga pesanan sudah berubah. Tampilkan total terbaru lalu minta konfirmasi." },
  tanggal_terlalu_dekat: { status: 409, message: "Tanggal ambilnya terlalu dekat atau sudah lewat." },
  tanggal_tutup: { status: 409, message: "Toko tutup di tanggal itu." },
  tanggal_penuh: { status: 409, message: "Pesanan di tanggal itu sudah penuh." },
  jam_tidak_sah: { status: 409, message: "Jam itu tidak bisa. Pilih jam lain." },
  jam_tidak_bisa: { status: 409, message: "Jam itu tidak bisa. Pilih jam lain." },
  antar_tidak_tersedia: { status: 409, message: "Toko ini sedang tidak mengantar." },
  refund_melebihi_dana: { status: 409, message: "Nominal refund melebihi dana yang sudah diterima." },
  bukti_sudah_dipakai: { status: 409, message: "Bukti ini sudah pernah dipakai untuk pesanan lain." },
  pesanan_ambigu: { status: 409, message: "Ada lebih dari satu pesanan yang cocok. Pilih pesanannya dulu." },
  status_tidak_sesuai: { status: 409, message: "Pesanan ini sudah diproses. Muat ulang halamannya." },
  persiapan_belum_lengkap: { status: 409, message: "Nama toko, kue, dan jadwal harus diisi dulu sebelum toko dibuka." },
  toko_sudah_aktif: { status: 409, message: "Toko sudah buka." },
  email_terpakai: { status: 409, message: "Email ini sudah terdaftar. Langsung masuk saja." },
  foto_terlalu_besar: { status: 413, message: "Fotonya terlalu besar. Maksimal 4 MB." },
  format_foto_tidak_sah: { status: 415, message: "Format fotonya harus JPEG, PNG, atau WebP." },
  terlalu_sering: { status: 429, message: "Pelan-pelan saja. Tunggu sebentar, lalu kirim lagi." },
  kuota_habis: { status: 429, message: "Batas kirim sedang habis. Coba lagi sebentar lagi." },
  layanan_tidak_tersedia: { status: 503, message: "Layanan sedang tidak tersedia. Coba lagi sebentar lagi." },
} as const;

export type KodeGalatApi = keyof typeof GALAT;

export class GalatApi extends Error {
  readonly status: number;

  constructor(
    readonly code: KodeGalatApi,
    message: string = GALAT[code].message,
    readonly tungguDetik?: number,
  ) {
    super(message);
    this.name = "GalatApi";
    this.status = GALAT[code].status;
  }
}

export async function untukAgen<T>(kerja: Promise<T>): Promise<T> {
  try {
    return await kerja;
  } catch (galat) {
    throw galat instanceof GalatApi ? new GalatAlat(galat.code as KodeGalat, galat.message) : galat;
  }
}

type Jawaban<T> = { data: T | null; error: { message: string } | null };

export function galatDariDatabase(pesan: string, apa: string): Error {
  return Object.hasOwn(GALAT, pesan) ? new GalatApi(pesan as KodeGalatApi) : new Error(`${apa}: ${pesan}`);
}

export function hasilWajib<T>({ data, error }: Jawaban<T>, apa: string): T {
  if (error) throw galatDariDatabase(error.message, apa);
  if (data === null) throw new GalatApi("tidak_ditemukan");
  return data;
}
