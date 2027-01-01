import type { Toko } from "@/lib/tipe";

export type Rekening = { metode: string; nomor: string; atas_nama: string };

export const BATAS_REKENING = 8;
const POLA = /^(.+?)\s+(\d[\d\s.-]*?)(?:\s+a\.n\.\s*(.*))?$/i;

export function bacaRekening({ rekening, nama_penerima }: Pick<Toko, "rekening" | "nama_penerima">): Rekening[] {
  return rekening
    .split("\n")
    .map((baris) => baris.trim())
    .filter(Boolean)
    .map((baris) => {
      const [, metode = baris, nomor = "", atasNama = nama_penerima] = baris.match(POLA) ?? [];
      return { metode, nomor, atas_nama: atasNama.trim() };
    });
}

export function tulisSatuRekening({ metode, nomor, atas_nama }: Rekening): string {
  return [metode, nomor, atas_nama && `a.n. ${atas_nama}`].filter(Boolean).join(" ");
}

export function tulisRekening(daftar: Rekening[]): string {
  return daftar.map(tulisSatuRekening).join("\n");
}

export function gabungRekening(lama: Rekening[], baru: Rekening[]): Rekening[] {
  const kunci = (r: Rekening) => r.metode.toLowerCase();
  const diganti = new Set(baru.map(kunci));
  return [...lama.filter((r) => !diganti.has(kunci(r))), ...baru];
}

export function metodeBayar(toko: Pick<Toko, "qris_url" | "rekening" | "nama_penerima">): string[] {
  return [...(toko.qris_url ? ["QRIS"] : []), ...bacaRekening(toko).map((r) => r.metode)];
}

export function penerimaSah(toko: Pick<Toko, "qris_url" | "rekening" | "nama_penerima">): string[] {
  const nama = [...(toko.qris_url ? [toko.nama_penerima] : []), ...bacaRekening(toko).map((r) => r.atas_nama)];
  return nama.every(Boolean) ? [...new Set(nama)] : [];
}

const METODE_DIKENAL: [nama: string, pola: string][] = [
  ["QRIS", "qris"],
  ["BCA", "bca"],
  ["BRI", "bri"],
  ["BNI", "bni"],
  ["Mandiri", "mandiri"],
  ["BSI", "bsi"],
  ["SeaBank", "sea ?bank"],
  ["GoPay", "go-?pay"],
  ["DANA", "dana"],
  ["OVO", "ovo"],
  ["ShopeePay", "shopee ?pay"],
];
const BATAL = "(?:ga|gak|nggak|ngga|enggak|tidak|jangan|batal|hapus|tanpa)";

export function metodeBelumLengkap(ucapan: string[], toko: Pick<Toko, "qris_url" | "rekening" | "nama_penerima">): string[] {
  const tersimpan = metodeBayar(toko).map((m) => m.toLowerCase());
  return METODE_DIKENAL.filter(([, pola]) => {
    const terakhir = ucapan.findLast((u) => new RegExp(`\\b${pola}\\b`, "i").test(u));
    if (!terakhir || tersimpan.some((m) => new RegExp(`\\b${pola}\\b`).test(m))) return false;
    return !new RegExp(`\\b${BATAL}\\b(\\s+\\w+)?\\s+${pola}\\b|\\b${pola}\\b(\\s+\\w+)?\\s+${BATAL}\\b`, "i").test(terakhir);
  }).map(([nama]) => nama);
}

export function nomorTertukar({ metode, nomor }: Rekening, lain: Rekening[], ucapan: string[]): string | null {
  const angka = (teks: string) => teks.replace(/\D/g, "");
  const kembar = lain.find((r) => r.metode.toLowerCase() !== metode.toLowerCase() && angka(r.nomor) === angka(nomor));
  if (!kembar) return null;
  const disengaja = ucapan.some(
    (u) => u.toLowerCase().includes(metode.toLowerCase()) && (angka(u).includes(angka(nomor)) || /nomor(nya)? sama|sama (kayak|seperti|dengan|aja|juga)/i.test(u)),
  );
  return disengaja ? null : kembar.metode;
}
