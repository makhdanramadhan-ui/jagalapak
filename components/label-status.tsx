import type { StatusPesanan } from "@/lib/tipe";

const LABEL: Record<StatusPesanan, { teks: string; gaya: string }> = {
  draf: { teks: "Disusun", gaya: "bg-lembut text-redup" },
  menunggu: { teks: "Menunggu", gaya: "bg-kunyit-muda text-kunyit" },
  disetujui: { teks: "Diterima", gaya: "bg-pandan-muda text-pandan" },
  selesai: { teks: "Selesai", gaya: "bg-lembut text-tinta" },
  ditolak: { teks: "Ditolak", gaya: "bg-bahaya-muda text-bahaya" },
  dibatalkan: { teks: "Dibatalkan", gaya: "bg-lembut text-redup" },
};

const DASAR = "inline-flex rounded-full px-2.5 py-1 text-sm font-semibold";

export function LabelStatus({ status }: { status: StatusPesanan }) {
  const { teks, gaya } = LABEL[status];
  return <span className={`${DASAR} ${gaya}`}>{teks}</span>;
}

export function LabelPercobaan() {
  return <span className={`${DASAR} border border-garis-tegas text-redup`}>Percobaan</span>;
}
