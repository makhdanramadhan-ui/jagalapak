import { rupiah } from "@/lib/format";
import type { Toko } from "@/lib/tipe";
import type { PesananBerisi } from "./penyimpanan";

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
  const atasNama = toko.nama_penerima ? ` a.n. ${toko.nama_penerima}` : "";
  return [
    `Pembayaran ${kode}: ${rupiah(total)}`,
    ...(toko.qris_url ? [`QRIS${atasNama}`] : []),
    ...(toko.rekening ? [`Transfer: ${toko.rekening}${toko.qris_url ? "" : atasNama}`] : []),
    "Setelah bayar, kirim foto buktinya di chat ini ya, Kak.",
  ].join("\n");
}
