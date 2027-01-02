import "server-only";
import type { HasilAgen, HasilPendamping, Kemajuan, KunciLangkah, Pendampingan } from "@/lib/tipe";
import { dampingiPenjual } from "./agen-pendamping";
import { layaniPelanggan } from "./agen-toko";
import type { Kantor } from "./kantor";
import { ambilKemajuan, slugUnik } from "./alat-pendamping";
import { penyediaDariEnv } from "./model";
import { bacaObrolan, kirimObrolan, mundurLangkah, ulangObrolan } from "./obrolan";
import { penyimpananSupabase } from "./penyimpanan-supabase";
import { pesanLangsung, type HasilPesanLangsung, type MasukanPesanan } from "./pesan-langsung";

export { GalatAlat } from "./galat";
export { BATAS_PANJANG_PESAN, TerlaluSering } from "./obrolan";

export function jalankanAgen(input: { pelangganId: string; pesan: string }): Promise<HasilAgen> {
  return layaniPelanggan({ penyimpanan: penyimpananSupabase(), penyedia: penyediaDariEnv() }, input);
}

export function ajukanLangsung(
  input: MasukanPesanan & { pelangganId: string; kunci: string },
): Promise<HasilPesanLangsung> {
  return pesanLangsung({ penyimpanan: penyimpananSupabase() }, input);
}

export function jalankanPendamping(input: { tokoId: string; pesan: string }): Promise<HasilPendamping> {
  return dampingiPenjual({ penyimpanan: penyimpananSupabase(), penyedia: penyediaDariEnv() }, input);
}

export function bacaPendampingan(tokoId: string): Promise<Pendampingan> {
  return bacaObrolan(penyimpananSupabase(), tokoId);
}

export function ulangPendampingan(tokoId: string): Promise<Pendampingan> {
  return ulangObrolan(penyimpananSupabase(), tokoId);
}

export function mundurKeLangkah(tokoId: string, langkah: KunciLangkah): Promise<Pendampingan> {
  return mundurLangkah(penyimpananSupabase(), tokoId, langkah);
}

export function kirimKePendamping({
  kantor,
  ...input
}: {
  tokoId: string;
  pesan: string;
  fokusLangkah?: KunciLangkah | null;
  kantor: Kantor;
}): Promise<Pendampingan> {
  return kirimObrolan({ penyimpanan: penyimpananSupabase(), penyedia: penyediaDariEnv(), kantor }, input);
}

export function hitungKemajuan(tokoId: string): Promise<Kemajuan> {
  return ambilKemajuan(penyimpananSupabase(), tokoId);
}

export function alamatToko(tokoId: string, nama: string): Promise<string> {
  return slugUnik(penyimpananSupabase(), tokoId, nama);
}
