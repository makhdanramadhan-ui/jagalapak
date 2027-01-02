import type { CSSProperties } from "react";

export type WarnaBawaan = {
  nilai: "cokelat" | "merah" | "hijau" | "biru" | "pink" | "krem" | "ungu";
  teks: string;
  keterangan: string;
  hex: string;
  muda: string;
};

export const WARNA_BAWAAN: readonly WarnaBawaan[] = [
  { nilai: "cokelat", teks: "Cokelat", keterangan: "Hangat & klasik", hex: "#6b3f2a", muda: "#f7ecdf" },
  { nilai: "merah", teks: "Merah", keterangan: "Ceria & khas Kuelola", hex: "#a1264b", muda: "#fbe8e8" },
  { nilai: "hijau", teks: "Hijau", keterangan: "Segar & alami", hex: "#2b6243", muda: "#e5f1e1" },
  { nilai: "biru", teks: "Biru", keterangan: "Tenang & bersih", hex: "#2a5583", muda: "#e3edf7" },
  { nilai: "pink", teks: "Pink", keterangan: "Manis & lembut", hex: "#b8326a", muda: "#fce8f1" },
  { nilai: "krem", teks: "Krem", keterangan: "Hangat & netral", hex: "#8a5a2b", muda: "#f8f1e5" },
  { nilai: "ungu", teks: "Ungu", keterangan: "Elegan & beda", hex: "#6d3b8e", muda: "#f2eaf8" },
] as const;

const PETA_WARNA = new Map<string, WarnaBawaan>(WARNA_BAWAAN.map((w) => [w.nilai, w]));

export function normalisasiWarna(masukan: string): string | null {
  const bersih = masukan.trim().toLowerCase();
  if (PETA_WARNA.has(bersih)) return bersih;
  const hex3 = /^#([0-9a-f]{3})$/.exec(bersih);
  if (hex3) {
    const [r, g, b] = hex3[1];
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  if (/^#[0-9a-f]{6}$/.test(bersih)) return bersih;
  return null;
}

export function warnaKeHex(warna: string): string {
  const bawaan = PETA_WARNA.get(warna.toLowerCase());
  if (bawaan) return bawaan.hex;
  return normalisasiWarna(warna) ?? "#6b3f2a";
}

function campurPutih(hex: string, rasio = 0.12): string {
  const r = Number.parseInt(hex.slice(1, 3), 16);
  const g = Number.parseInt(hex.slice(3, 5), 16);
  const b = Number.parseInt(hex.slice(5, 7), 16);
  const c = (n: number) => Math.round(n * rasio + 255 * (1 - rasio)).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

function campurHitam(hex: string, rasio = 0.2): string {
  const r = Number.parseInt(hex.slice(1, 3), 16);
  const g = Number.parseInt(hex.slice(3, 5), 16);
  const b = Number.parseInt(hex.slice(5, 7), 16);
  const c = (n: number) => Math.round(n * (1 - rasio)).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

export function gayaWarna(warna: string): CSSProperties {
  const bawaan = PETA_WARNA.get(warna.toLowerCase());
  if (bawaan) {
    return { "--toko": bawaan.hex, "--toko-muda": bawaan.muda } as CSSProperties;
  }
  const hex = normalisasiWarna(warna);
  if (!hex) return {};
  return { "--toko": hex, "--toko-muda": campurPutih(hex) } as CSSProperties;
}

export function gayaTemaDashboard(warna?: string | null): CSSProperties {
  if (!warna) return {};
  const bawaan = PETA_WARNA.get(warna.toLowerCase());
  const utama = bawaan ? bawaan.hex : normalisasiWarna(warna);
  if (!utama) return {};
  const muda = bawaan ? bawaan.muda : campurPutih(utama);
  return {
    "--toko": utama,
    "--toko-muda": muda,
    "--tema-beri": utama,
    "--tema-beri-tua": campurHitam(utama, 0.22),
    "--tema-lembut": muda,
  } as CSSProperties;
}

export function labelWarna(warna: string): string {
  const bawaan = PETA_WARNA.get(warna.toLowerCase());
  return bawaan ? bawaan.teks : warna.toUpperCase();
}
