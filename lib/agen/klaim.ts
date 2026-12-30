export type AturanKlaim = { kata: string; alat: string[] };

function kalimatPernyataan(teks: string): string[] {
  return (teks.match(/[^.!?\n]+[.!?]?/g) ?? []).filter(
    (kalimat) => !kalimat.endsWith("?") && !/^\s*(sekarang|selanjutnya|berikutnya|yuk|ayo|nanti)\b/.test(kalimat),
  );
}

export function klaimTanpaAlat(balasan: string, berhasil: Set<string>, aturan: AturanKlaim[]): string | null {
  const kalimat = kalimatPernyataan(balasan.toLowerCase());
  for (const { kata, alat } of aturan) {
    if (alat.some((nama) => berhasil.has(nama))) continue;
    const pola = new RegExp(`\\b(sudah|telah|berhasil|saya|aku|kami|kita)\\b[^,]{0,40}\\b(di)?(${kata})\\b`);
    if (kalimat.some((k) => pola.test(k))) return alat.join(" atau ");
  }
  return null;
}
