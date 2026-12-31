import { rupiah } from "@/lib/format";
import type { Toko } from "@/lib/tipe";
import type { PesananBerisi } from "./penyimpanan";
import { bacaRekening, tulisSatuRekening } from "./rekening";

const BLOK_TAGIHAN = /(^|\n)\s*Pembayaran JL-\d+:[\s\S]*$/;

export function tanpaTagihan(teks: string): string {
  return teks.replace(BLOK_TAGIHAN, "").trim();
}

export function sudahDibayar({ bukti }: Pick<PesananBerisi, "bukti">): boolean {
  return bukti.some((b) => b.status === "cocok");
}

export function perluDibayar(toko: Toko, pesanan: Pick<PesananBerisi, "status" | "bukti">): boolean {
  return toko.cara_bayar === "di_muka" && pesanan.status === "menunggu" && !sudahDibayar(pesanan);
}

export function tulisTagihan(toko: Toko, { kode, total }: Pick<PesananBerisi, "kode" | "total">): string {
  const tujuan = [
    ...(toko.qris_url ? [`QRIS di foto${toko.nama_penerima ? ` a.n. ${toko.nama_penerima}` : ""}`] : []),
    ...bacaRekening(toko).map(tulisSatuRekening),
  ];
  return [
    `Pembayaran ${kode}: ${rupiah(total)}`,
    ...(tujuan.length > 1 ? ["Bayar lewat salah satu:", ...tujuan.map((t) => `- ${t}`)] : tujuan),
    "Setelah bayar, kirim foto buktinya di chat ini ya, Kak.",
  ].join("\n");
}
