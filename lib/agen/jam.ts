const JAM = "(\\d{1,2})(?:[.:](\\d{2}))?";
const RENTANG = new RegExp(`(?<![\\d.:])${JAM}\\s*(?:-|\u2013|sampai|hingga|s\\/d|s\\.d\\.?)\\s*(?:(?:jam|pukul)\\s+)?${JAM}(?![\\d.:]*\\d)`, "gi");
const JEDA_PILIHAN_MENIT = 30;
const RENTANG_BAWAAN = { buka: "06:00", tutup: "21:00" };

type RentangJam = { buka: string; tutup: string };

function rapikan(jam: string, menit = "00"): string {
  return `${jam.padStart(2, "0")}:${menit}`;
}

function menitDari(jam: string): number {
  const [j, m] = jam.split(":").map(Number);
  return j * 60 + m;
}

export function jamSah(jam: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(jam);
}

export function jamWib(sekarang = new Date()): string {
  return sekarang.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
}

export function rentangJam(jamBuka: string): RentangJam | null {
  const rentang = [...jamBuka.matchAll(RENTANG)]
    .map(([, j1, m1, j2, m2]) => ({ buka: rapikan(j1, m1), tutup: rapikan(j2, m2) }))
    .filter(({ buka, tutup }) => jamSah(buka) && (jamSah(tutup) || tutup === "24:00") && buka < tutup);
  if (rentang.length === 0) return null;
  return { buka: rentang.map((r) => r.buka).sort()[0], tutup: rentang.map((r) => r.tutup).sort().reverse()[0] };
}

export function pilihanJam(jamBuka: string): string[] {
  const { buka, tutup } = rentangJam(jamBuka) ?? RENTANG_BAWAAN;
  const mulai = menitDari(buka);
  const jumlah = Math.floor((menitDari(tutup) - mulai) / JEDA_PILIHAN_MENIT) + 1;
  return Array.from({ length: jumlah }, (_, i) => {
    const menit = mulai + i * JEDA_PILIHAN_MENIT;
    return rapikan(String(Math.floor(menit / 60)), String(menit % 60).padStart(2, "0"));
  }).filter(jamSah);
}
