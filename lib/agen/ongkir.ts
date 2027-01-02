import { rupiah } from "@/lib/format";

export type TarifOngkir = { label: string; harga: number };

const PEMISAH_TARIF = " | Tarif: ";

export function tulisWilayahDanTarif(
  wilayah: string,
  { tarif, aturanTarif }: { tarif?: TarifOngkir[]; aturanTarif?: string } = {},
): string {
  const bersih = wilayah.split(PEMISAH_TARIF)[0].trim();
  if (tarif && tarif.length >= 2) {
    const bagianTarif = tarif
      .map((t) => `${t.label.trim()} = ${t.harga === 0 ? "Gratis" : rupiah(t.harga)}`)
      .join("; ");
    const gabung = bersih ? `${bersih}${PEMISAH_TARIF}${bagianTarif}` : `Tarif: ${bagianTarif}`;
    return gabung.slice(0, 120);
  }
  if (aturanTarif?.trim()) {
    const gabung = bersih ? `${bersih}${PEMISAH_TARIF}${aturanTarif.trim()}` : `Tarif: ${aturanTarif.trim()}`;
    return gabung.slice(0, 120);
  }
  return bersih.slice(0, 120);
}

export function bacaTarifOngkir(wilayahAntar: string | null | undefined): TarifOngkir[] {
  if (!wilayahAntar) return [];
  const idx = wilayahAntar.indexOf("Tarif:");
  if (idx < 0) return [];
  const isi = wilayahAntar.slice(idx + "Tarif:".length).trim();
  const hasil: TarifOngkir[] = [];
  for (const bagian of isi.split(";")) {
    const cocok = /^(.+?)\s*=\s*(gratis|rp\s*[\d.]+|\d+)$/i.exec(bagian.trim());
    if (!cocok) continue;
    const label = cocok[1].trim();
    const mentah = cocok[2].trim().toLowerCase();
    const harga = mentah === "gratis" ? 0 : Number.parseInt(mentah.replace(/\D/g, ""), 10);
    if (label && Number.isFinite(harga) && harga >= 0) hasil.push({ label, harga });
  }
  return hasil.length >= 2 ? hasil : [];
}

export function bacaAturanTarif(wilayahAntar: string | null | undefined): string | null {
  if (!wilayahAntar) return null;
  const idx = wilayahAntar.indexOf("Tarif:");
  if (idx < 0) return null;
  const isi = wilayahAntar.slice(idx + "Tarif:".length).trim();
  return isi || null;
}

export function ringkasWilayah(wilayahAntar: string | null | undefined): string {
  if (!wilayahAntar) return "";
  return wilayahAntar.split(PEMISAH_TARIF)[0].trim();
}
