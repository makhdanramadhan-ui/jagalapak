import { PilihSatu } from "@/components/ui/isian";
import type { CaraTerima } from "@/lib/tipe";

export type SaringanTerima = CaraTerima | "semua";

const OPSI: { nilai: SaringanTerima; teks: string }[] = [
  { nilai: "semua", teks: "Semua" },
  { nilai: "ambil", teks: "Ambil di toko" },
  { nilai: "antar", teks: "Diantar" },
];

export function saringTerima<T extends { cara_terima: CaraTerima }>(pesanan: T[], saringan: SaringanTerima): T[] {
  return saringan === "semua" ? pesanan : pesanan.filter((p) => p.cara_terima === saringan);
}

export function SaringTerima({ nilai, onPilih }: { nilai: SaringanTerima; onPilih: (nilai: SaringanTerima) => void }) {
  return <PilihSatu label="Cara terima" nama="cara_terima" opsi={OPSI} nilai={nilai} onPilih={onPilih} />;
}
