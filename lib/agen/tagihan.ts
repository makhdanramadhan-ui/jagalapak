import { rupiah, tulisJam } from "@/lib/format";
import type { Toko } from "@/lib/tipe";
import { jamWib } from "./jam";
import type { PesananBerisi } from "./penyimpanan";
import { bacaRekening, tulisSatuRekening } from "./rekening";

const BATAS_BAYAR_MS = 3 * 60 * 60 * 1000;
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

function batasBayar(diajukanPada: string): string {
  const batas = new Date(Date.parse(diajukanPada) + BATAS_BAYAR_MS);
  const hari = batas.toLocaleDateString("id-ID", { weekday: "long", timeZone: "Asia/Jakarta" });
  return `${hari} ${tulisJam(jamWib(batas))}`;
}

export function tulisTagihan(
  toko: Toko,
  { kode, total, bukti, diajukan_pada }: Pick<PesananBerisi, "kode" | "total" | "bukti" | "diajukan_pada">,
): string {
  const tujuan = tujuanBayar(toko);
  return [
    `Pembayaran ${kode}: ${rupiah(total)}`,
    ...(tujuan.length > 1 ? ["Bayar lewat salah satu:", ...tujuan.map((t) => `- ${t}`)] : tujuan),
    ...(bukti.length === 0 && diajukan_pada
      ? [`Dibayar paling lambat ${batasBayar(diajukan_pada)} ya, lewat dari itu pesanan batal otomatis.`]
      : []),
    "Setelah bayar, kirim foto buktinya di chat ini ya, Kak.",
  ].join("\n");
}
