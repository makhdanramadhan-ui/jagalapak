import "server-only";
import { randomUUID } from "node:crypto";
import { GalatApi, galatDariDatabase } from "./galat";
import { dbServer } from "./klien";

export type HasilRpc = Record<string, unknown>;

export async function rpcV2<T extends HasilRpc = HasilRpc>(
  nama: string,
  params: Record<string, unknown>,
  apa: string,
): Promise<T> {
  const { data, error } = await dbServer().rpc(nama, params);
  if (error) throw galatDariDatabase(error.message, apa);
  if (data === null || data === undefined) throw new GalatApi("tidak_ditemukan");
  return data as T;
}

export const aktorPenjual = (tokoId: string) => `penjual:${tokoId}`;
export const aktorPelanggan = (pelangganId: string) => `pelanggan:${pelangganId}`;
export const aktorSistem = (nama = "sistem") => `sistem:${nama}`;

export function kunciBaru(): string {
  return randomUUID();
}

export function kunciSah(kunci: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(kunci);
}

export type HasilPesanan = {
  id: string;
  kode: string;
  versi: number;
  status: string;
};

export type HasilDraf = HasilPesanan & { total: number };

export type HasilSetujui = HasilPesanan & {
  pembayaran: { id: string; metode: string; status: string; nominal: number; durasi_detik: number };
};

export type HasilInstruksi = {
  pembayaran_id: string;
  status: string;
  instruksi_terkirim_pada: string | null;
  kedaluwarsa_pada: string | null;
  pesanan_versi: number;
  berubah: boolean;
};

export type HasilTerimaBukti = {
  bukti_id: string;
  pesanan_id: string;
  status: string;
  percobaan: number;
  tepat_waktu: boolean;
  versi: number;
  duplikat: boolean;
};

export type HasilNilaiBukti = {
  bukti_id: string;
  pesanan_id: string;
  status: string;
  pesanan_status: string;
  pembayaran_status: string;
  versi: number;
  dipulihkan: boolean;
};

export type HasilPutusan = HasilPesanan & { pembayaran_status?: string };

export type HasilRefund = {
  refund_id: string;
  pesanan_id: string;
  status: string;
  nominal: number;
  versi: number;
};

export type HasilKedaluwarsa = {
  kedaluwarsa: boolean;
  id: string;
  status: string;
  pembayaran_status: string;
  versi: number;
};

export async function panggilPesanana(
  nama: string,
  tokoId: string,
  pesananId: string,
  aktor: string,
  kunci: string,
  versi: number,
  keputusan: string,
  alasan?: string | null,
): Promise<HasilPutusan> {
  return rpcV2<HasilPutusan>(
    nama,
    {
      p_toko_id: tokoId,
      p_pesanan_id: pesananId,
      p_aktor: aktor,
      p_kunci: kunci,
      p_versi: versi,
      p_keputusan: keputusan,
      p_alasan: alasan ?? null,
    },
    "Memproses keputusan pesanan",
  );
}
