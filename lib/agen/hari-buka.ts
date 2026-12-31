import { GalatAlat } from "./galat";

export const NAMA_HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"] as const;

export type NamaHari = (typeof NAMA_HARI)[number];

const HARI = "(?:senin|selasa|rabu|kamis|jum'?at|sabtu|minggu|ahad)";
const SAMPAI = "\\s*(?:-|\u2013|sampai|hingga|s\\/d|s\\.d\\.?)\\s*(?:hari\\s+)?";
const RENTANG = new RegExp(`(${HARI})(?:${SAMPAI}(${HARI}))?`, "g");
const DERETAN = `${HARI}(?:(?:${SAMPAI}|\\s*(?:&|dan)\\s*)${HARI})*`;
const LIBUR = new RegExp(
  `(?:tutup|libur|kecuali)\\s+(?:(?:setiap|tiap|hari)\\s+)*${DERETAN}|${DERETAN}\\s+(?:tutup|libur)`,
  "g",
);

function indeks(nama: string): number {
  if (nama === "ahad") return 0;
  return NAMA_HARI.findIndex((h) => h.toLowerCase() === nama.replace("'", ""));
}

function hariDisebut(teks: string): Set<number> {
  const hari = new Set<number>();
  for (const [, awal, akhir] of teks.matchAll(RENTANG)) {
    const mulai = indeks(awal);
    const panjang = akhir ? (indeks(akhir) - mulai + 7) % 7 : 0;
    for (let i = 0; i <= panjang; i += 1) hari.add((mulai + i) % 7);
  }
  return hari;
}

export function hariTutup(jamBuka: string): NamaHari[] {
  const teks = jamBuka.toLowerCase();
  const libur = hariDisebut((teks.match(LIBUR) ?? []).join(" ; "));
  const buka = hariDisebut(teks.replace(LIBUR, " "));
  const tutup = NAMA_HARI.filter((_, i) => libur.has(i) || (buka.size > 0 && !buka.has(i)));
  return tutup.length < NAMA_HARI.length ? tutup : [];
}

export function hariDari(tanggal: string): NamaHari {
  return NAMA_HARI[new Date(tanggal).getUTCDay()];
}

export function tutupMingguan(tanggal: string, jamBuka: string): boolean {
  return hariTutup(jamBuka).includes(hariDari(tanggal));
}

export function tulisHariBuka(hari: readonly NamaHari[]): string {
  const dariSenin = [...NAMA_HARI.slice(1), NAMA_HARI[0]].filter((h) => hari.includes(h));
  if (dariSenin.length === NAMA_HARI.length) return "Setiap hari";
  const jarak = (NAMA_HARI.indexOf(dariSenin[dariSenin.length - 1]) - NAMA_HARI.indexOf(dariSenin[0]) + 7) % 7;
  const berurutan = dariSenin.length > 2 && jarak === dariSenin.length - 1;
  return berurutan ? `${dariSenin[0]}-${dariSenin[dariSenin.length - 1]}` : dariSenin.join(", ");
}

export function wajibHariCocok(diminta: string, namaHari: string) {
  if (hariDari(diminta) === namaHari) return;
  throw new GalatAlat(
    "masukan_tidak_valid",
    `${diminta} adalah hari ${hariDari(diminta)}, bukan ${namaHari}. Cocokkan lagi dengan KALENDER sesuai permintaannya.`,
  );
}
