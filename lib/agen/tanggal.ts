import type { Toko } from "@/lib/tipe";

const HARI_MS = 86_400_000;
const BATAS_CARI_HARI = 90;

export type Jadwal = { tutup: string[]; terisi: Record<string, number> };
export type AlasanTanggal = "terlalu_dekat" | "tutup" | "penuh";

export function hariIniWib(sekarang = new Date()): string {
  return sekarang.toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
}

export function tambahHari(tanggal: string, jumlah: number): string {
  return new Date(Date.parse(tanggal) + jumlah * HARI_MS).toISOString().slice(0, 10);
}

export function tanggalSah(tanggal: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) return false;
  const waktu = Date.parse(tanggal);
  return !Number.isNaN(waktu) && new Date(waktu).toISOString().startsWith(tanggal);
}

export function namaTanggal(tanggal: string): string {
  return new Date(tanggal).toLocaleDateString("id-ID", { dateStyle: "full", timeZone: "UTC" });
}

export const NAMA_HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"] as const;

export function hariDari(tanggal: string): (typeof NAMA_HARI)[number] {
  return NAMA_HARI[new Date(tanggal).getUTCDay()];
}

export function batasCari(tanggal: string): string {
  return tambahHari(tanggal, BATAS_CARI_HARI);
}

type Aturan = {
  toko: Pick<Toko, "minimal_hari_pesan" | "kapasitas_harian">;
  adaPreorder: boolean;
  hariIni: string;
  jadwal: Jadwal;
};

export function alasanTanggalDitolak(tanggal: string, aturan: Aturan): AlasanTanggal | null {
  const { toko, adaPreorder, hariIni, jadwal } = aturan;
  const jarak = adaPreorder ? (toko.minimal_hari_pesan ?? 0) : 0;
  if (tanggal < tambahHari(hariIni, jarak)) return "terlalu_dekat";
  if (jadwal.tutup.includes(tanggal)) return "tutup";
  const penuh =
    adaPreorder && toko.kapasitas_harian !== null && (jadwal.terisi[tanggal] ?? 0) >= toko.kapasitas_harian;
  return penuh ? "penuh" : null;
}

export function tanggalTerdekat(mulai: string, aturan: Aturan): string | null {
  const awal = mulai < aturan.hariIni ? aturan.hariIni : mulai;
  for (let geser = 0; geser <= BATAS_CARI_HARI; geser += 1) {
    const calon = tambahHari(awal, geser);
    if (alasanTanggalDitolak(calon, aturan) === null) return calon;
  }
  return null;
}
