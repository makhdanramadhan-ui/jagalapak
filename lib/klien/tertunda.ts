import { GalatPermintaan } from "./api";

const AWALAN = "kuelola:tertunda:";
const MASA_BERLAKU_MS = 15 * 60 * 1000;

type CatatanTertunda = {
  kunci: string;
  sidik: string;
  dibuatPada: number;
};

function penyimpanan(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function sidikAksi(teks: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < teks.length; i += 1) {
    const c = teks.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
}

export function sidikBerkas(berkas: Pick<File, "name" | "size" | "lastModified">): string {
  return sidikAksi(`${berkas.name}:${berkas.size}:${berkas.lastModified}`);
}

export function bersihkanKunciTertundaLain(awalanRuang: string, ruangAktif: string): void {
  const store = penyimpanan();
  if (!store) return;
  const kunciAktif = `${AWALAN}${ruangAktif}`;
  const awalanPenuh = `${AWALAN}${awalanRuang}`;
  const hapus: string[] = [];
  for (let i = 0; i < store.length; i += 1) {
    const k = store.key(i);
    if (k && k.startsWith(awalanPenuh) && k !== kunciAktif) hapus.push(k);
  }
  for (const k of hapus) store.removeItem(k);
}

export function ambilAtauBuatKunciTertunda(
  ruang: string,
  sidik: string,
  sekarangMs = Date.now(),
): string {
  const store = penyimpanan();
  const namaKunci = `${AWALAN}${ruang}`;
  if (!store) return crypto.randomUUID();
  try {
    const mentah = store.getItem(namaKunci);
    if (mentah) {
      const lama = JSON.parse(mentah) as Partial<CatatanTertunda>;
      if (
        typeof lama.kunci === "string" &&
        typeof lama.sidik === "string" &&
        typeof lama.dibuatPada === "number" &&
        sekarangMs - lama.dibuatPada < MASA_BERLAKU_MS &&
        lama.sidik === sidik
      ) {
        return lama.kunci;
      }
    }
  } catch {
    // Abaikan data rusak dan ganti kunci baru.
  }
  const baru: CatatanTertunda = {
    kunci: crypto.randomUUID(),
    sidik,
    dibuatPada: sekarangMs,
  };
  try {
    store.setItem(namaKunci, JSON.stringify(baru));
  } catch {
    // Penyimpanan penuh atau dibatasi: lanjut dengan kunci baru.
  }
  return baru.kunci;
}

export function hapusKunciTertunda(ruang: string, kunci?: string): void {
  const store = penyimpanan();
  if (!store) return;
  const namaKunci = `${AWALAN}${ruang}`;
  if (!kunci) {
    store.removeItem(namaKunci);
    return;
  }
  try {
    const mentah = store.getItem(namaKunci);
    if (!mentah) return;
    const lama = JSON.parse(mentah) as Partial<CatatanTertunda>;
    if (lama.kunci === kunci) store.removeItem(namaKunci);
  } catch {
    store.removeItem(namaKunci);
  }
}

export function adalahHasilPasti(galat: unknown): boolean {
  if (!(galat instanceof GalatPermintaan)) return true;
  if (galat.status === 0 || galat.status === 408 || galat.status === 429) return false;
  return galat.status >= 200 && galat.status < 500;
}
