import { Bike, Store } from "lucide-react";
import type { BuktiBayar, CaraTerima, StatusPesanan } from "@/lib/tipe";

const LABEL: Record<StatusPesanan, { teks: string; gaya: string }> = {
  draf: { teks: "Disusun", gaya: "bg-lembut text-redup" },
  menunggu: { teks: "Menunggu", gaya: "bg-kunyit-muda text-kunyit" },
  disetujui: { teks: "Diterima", gaya: "bg-pandan-muda text-pandan" },
  diproses: { teks: "Diproses", gaya: "bg-[#e3edf7] text-[#2a5583]" },
  siap_diambil: { teks: "Siap diambil", gaya: "bg-pandan-muda text-pandan" },
  siap_dikirim: { teks: "Siap dikirim", gaya: "bg-pandan-muda text-pandan" },
  selesai: { teks: "Selesai", gaya: "bg-lembut text-tinta" },
  ditolak: { teks: "Ditolak", gaya: "bg-bahaya-muda text-bahaya" },
  dibatalkan: { teks: "Dibatalkan", gaya: "bg-lembut text-redup" },
};

const DASAR = "inline-flex rounded-full px-2.5 py-1 text-sm font-semibold";

export function LabelStatus({ status }: { status: StatusPesanan }) {
  const { teks, gaya } = LABEL[status];
  return <span className={`${DASAR} ${gaya}`}>{teks}</span>;
}

export function LabelBayar({ bukti }: { bukti: Pick<BuktiBayar, "status">[] }) {
  const ada = (status: BuktiBayar["status"]) => bukti.some((b) => b.status === status);
  if (ada("cocok")) return <span className={`${DASAR} bg-pandan-muda text-pandan`}>Bukti cocok</span>;
  if (ada("belum_dicek")) return <span className={`${DASAR} bg-kunyit-muda text-kunyit`}>Cek bukti</span>;
  return <span className={`${DASAR} bg-lembut text-redup`}>Belum dibayar</span>;
}

export function LabelTerima({ cara }: { cara: CaraTerima }) {
  const Ikon = cara === "antar" ? Bike : Store;
  return (
    <span className="inline-flex items-center gap-2 font-semibold">
      <Ikon aria-hidden className="size-5" />
      {cara === "antar" ? "Diantar" : "Ambil di toko"}
    </span>
  );
}

export function LabelPercobaan() {
  return <span className={`${DASAR} border border-garis-tegas text-redup`}>Percobaan</span>;
}
