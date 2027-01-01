const GALAT = {
  masukan_tidak_valid: { status: 400, message: "Isiannya belum lengkap atau belum benar. Coba periksa lagi." },
  belum_login: { status: 401, message: "Masuk dulu supaya bisa melanjutkan." },
  tidak_ditemukan: { status: 404, message: "Yang dicari tidak ada atau sudah dihapus." },
  stok_kurang: { status: 409, message: "Stok kuenya tidak cukup. Tambah stoknya dulu, atau tolak pesanan ini." },
  tanggal_terlalu_dekat: { status: 409, message: "Tanggal ambilnya terlalu dekat atau sudah lewat." },
  tanggal_tutup: { status: 409, message: "Toko tutup di tanggal itu." },
  tanggal_penuh: { status: 409, message: "Pesanan di tanggal itu sudah penuh." },
  jam_tidak_bisa: { status: 409, message: "Jam itu tidak bisa. Pilih jam lain." },
  status_tidak_sesuai: { status: 409, message: "Pesanan ini sudah diproses. Muat ulang halamannya." },
  persiapan_belum_lengkap: { status: 409, message: "Nama toko, kue, dan jadwal harus diisi dulu sebelum toko dibuka." },
  toko_sudah_aktif: { status: 409, message: "Toko sudah buka." },
  email_terpakai: { status: 409, message: "Email ini sudah terdaftar. Langsung masuk saja." },
  terlalu_sering: { status: 429, message: "Pelan-pelan saja. Tunggu sebentar, lalu kirim lagi." },
} as const;

export type KodeGalatApi = keyof typeof GALAT;

export class GalatApi extends Error {
  readonly status: number;

  constructor(
    readonly code: KodeGalatApi,
    message: string = GALAT[code].message,
  ) {
    super(message);
    this.name = "GalatApi";
    this.status = GALAT[code].status;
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
