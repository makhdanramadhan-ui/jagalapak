import type { StatusPembayaran, StatusPesanan } from "./tipe";

const POLA_USERNAME = /^[a-z0-9_]{3,24}$/;

export function normalisasiUsername(masukan: string): string | null {
  const bersih = masukan.trim().replace(/^@+/, "").toLowerCase();
  return POLA_USERNAME.test(bersih) ? bersih : null;
}

export function ekstrakBatasBatalMenit(teks: string): number | null {
  const rendah = teks.toLowerCase();
  if (/(tidak|gak|ga|nggak|tak)\s+(bisa|boleh)\s+(di)?batal|tanpa pembatalan|no cancel/.test(rendah)) {
    return 0;
  }
  const menit = /(\d+)\s*menit\b/.exec(rendah);
  if (menit) return Number(menit[1]);
  const jam = /(\d+)\s*jam\b/.exec(rendah);
  if (jam) return Number(jam[1]) * 60;
  const hari = /(\d+)\s*hari\b/.exec(rendah);
  if (hari) return Number(hari[1]) * 24 * 60;
  return null;
}

export function bacaBatasBatalMenit(
  toko: { batas_batal_menit?: number | null },
  pengetahuan: { topik: string; isi: string }[] = [],
): number | null {
  if (typeof toko.batas_batal_menit === "number") return toko.batas_batal_menit;
  const aturan = pengetahuan.find((p) => /batal|cancel/i.test(`${p.topik} ${p.isi}`));
  return aturan ? ekstrakBatasBatalMenit(aturan.isi) : null;
}

export function labelBatasBatal(menit: number | null): string | null {
  if (menit === null) return null;
  if (menit === 0) return "Pesanan tidak bisa dibatalkan mandiri setelah diajukan.";
  if (menit < 60) return `Pembatalan maksimal ${menit} menit setelah pemesanan.`;
  if (menit % (24 * 60) === 0) return `Pembatalan maksimal ${menit / (24 * 60)} hari setelah pemesanan.`;
  if (menit % 60 === 0) return `Pembatalan maksimal ${menit / 60} jam setelah pemesanan.`;
  return `Pembatalan maksimal ${Math.floor(menit / 60)} jam ${menit % 60} menit setelah pemesanan.`;
}

export type StatusBatal = { boleh: boolean; alasan?: string; sisaMenit?: number };

export function statusBisaBatal(
  pesanan: { status: StatusPesanan; dibuat_pada: string },
  batasMenit: number | null,
  sekarang = new Date(),
): StatusBatal {
  if (pesanan.status !== "menunggu" && pesanan.status !== "disetujui") {
    return { boleh: false, alasan: "Pesanan tidak bisa dibatalkan pada status ini." };
  }
  if (batasMenit === 0) {
    return { boleh: false, alasan: "Toko tidak menerima pembatalan mandiri." };
  }
  if (batasMenit !== null && batasMenit > 0) {
    const lewatMenit = (sekarang.getTime() - Date.parse(pesanan.dibuat_pada)) / 60_000;
    if (lewatMenit > batasMenit) {
      return { boleh: false, alasan: "Sudah melewati batas waktu pembatalan dari toko." };
    }
    return { boleh: true, sisaMenit: Math.max(1, Math.ceil(batasMenit - lewatMenit)) };
  }
  return { boleh: true };
}

const STATUS_SUDAH_BAYAR = new Set<StatusPembayaran>(["lunas", "bukti_cocok", "memeriksa", "perlu_cek"]);

export function statusBisaAjukanRefund(pesanan: {
  status: StatusPesanan;
  pembayaran?: { status: StatusPembayaran } | null;
}): boolean {
  if (!pesanan.pembayaran || !STATUS_SUDAH_BAYAR.has(pesanan.pembayaran.status)) return false;
  return pesanan.status !== "draf" && pesanan.status !== "menunggu";
}
