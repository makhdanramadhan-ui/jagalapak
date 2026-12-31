import { rupiah } from "@/lib/format";
import type { Toko } from "@/lib/tipe";
import type { PesananBerisi } from "./penyimpanan";
import { bacaRekening, tulisSatuRekening } from "./rekening";

const BLOK_TAGIHAN = /(^|\n)\s*Pembayaran JL-\d+:[\s\S]*$/;

export function tanpaTagihan(teks: string): string {
  return teks.replace(BLOK_TAGIHAN, "").trim();
}

export function buktiDiperiksa({ bukti }: Pick<PesananBerisi, "bukti">): boolean {
  return bukti.some((b) => b.status !== "tidak_cocok");
}

export function perluDibayar(toko: Toko, pesanan: Pick<PesananBerisi, "status" | "bukti">): boolean {
  return toko.cara_bayar === "di_muka" && pesanan.status === "menunggu" && !buktiDiperiksa(pesanan);
}

export function tujuanBayar(toko: Pick<Toko, "qris_url" | "rekening" | "nama_penerima">): string[] {
  return [
    ...(toko.qris_url ? [`QRIS${toko.nama_penerima ? ` a.n. ${toko.nama_penerima}` : ""}`] : []),
    ...bacaRekening(toko).map(tulisSatuRekening),
  ];
}

export function tulisTagihan(toko: Toko, { kode, total }: Pick<PesananBerisi, "kode" | "total">): string {
  const tujuan = tujuanBayar(toko);
  return [
    `Pembayaran ${kode}: ${rupiah(total)}`,
    ...(tujuan.length > 1 ? ["Bayar lewat salah satu:", ...tujuan.map((t) => `- ${t}`)] : tujuan),
    "Setelah bayar, kirim foto buktinya di chat ini ya, Kak.",
  ].join("\n");
}
