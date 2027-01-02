const LEBAR = 595;
const TINGGI = 842;
const MARGIN_X = 48;
const AWAL_Y = 788;
const JARAK_BARIS = 18;
const MAKS_KARAKTER = 76;

export type BarisPdf = { teks: string; tebal?: boolean; ukuran?: number };

function bersihkanTeks(teks: string): string {
  return teks
    .replace(/×/g, "x")
    .replace(/[—–]/g, "-")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function bungkusBaris(baris: BarisPdf[]): { teks: string; tebal: boolean; ukuran: number }[] {
  const hasil: { teks: string; tebal: boolean; ukuran: number }[] = [];
  for (const b of baris) {
    const tebal = Boolean(b.tebal);
    const ukuran = b.ukuran ?? 11;
    const teks = b.teks.trim();
    if (!teks) {
      hasil.push({ teks: "", tebal, ukuran });
      continue;
    }
    const kata = teks.split(/\s+/);
    let sekarang = "";
    for (const k of kata) {
      const calon = sekarang ? `${sekarang} ${k}` : k;
      if (calon.length > MAKS_KARAKTER && sekarang) {
        hasil.push({ teks: sekarang, tebal, ukuran });
        sekarang = k;
      } else {
        sekarang = calon;
      }
    }
    if (sekarang) hasil.push({ teks: sekarang, tebal, ukuran });
  }
  return hasil;
}

export function buatPdfNota(baris: BarisPdf[]): Uint8Array<ArrayBuffer> {
  const terbungkus = bungkusBaris(baris);
  const perintah: string[] = [];
  let y = AWAL_Y;
  for (const b of terbungkus) {
    if (y < 48) break;
    if (b.teks) {
      const font = b.tebal ? "/F2" : "/F1";
      perintah.push(`BT ${font} ${b.ukuran} Tf 1 0 0 1 ${MARGIN_X} ${y} Tm (${bersihkanTeks(b.teks)}) Tj ET`);
    }
    y -= b.ukuran >= 16 ? 24 : JARAK_BARIS;
  }
  const stream = perintah.join("\n");
  const panjangStream = Buffer.byteLength(stream, "latin1");

  const objek = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${LEBAR} ${TINGGI}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n`,
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n",
    `6 0 obj\n<< /Length ${panjangStream} >>\nstream\n${stream}\nendstream\nendobj\n`,
  ];

  const header = "%PDF-1.4\n";
  const offsets: number[] = [];
  let posisi = Buffer.byteLength(header, "latin1");
  for (const o of objek) {
    offsets.push(posisi);
    posisi += Buffer.byteLength(o, "latin1");
  }

  const xref = [
    `xref\n0 ${objek.length + 1}\n`,
    "0000000000 65535 f \n",
    ...offsets.map((off) => `${String(off).padStart(10, "0")} 00000 n \n`),
  ].join("");
  const trailer = `trailer\n<< /Size ${objek.length + 1} /Root 1 0 R >>\nstartxref\n${posisi}\n%%EOF\n`;
  const penuh = Buffer.from(header + objek.join("") + xref + trailer, "latin1");
  const out = new Uint8Array(new ArrayBuffer(penuh.length));
  out.set(penuh);
  return out;
}
