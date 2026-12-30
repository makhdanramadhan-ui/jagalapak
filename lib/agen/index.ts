import "server-only";
import type { HasilAgen, HasilPendamping, Kemajuan } from "@/lib/tipe";
import { dampingiPenjual } from "./agen-pendamping";
import { layaniPelanggan } from "./agen-toko";
import { ambilKemajuan } from "./alat-pendamping";
import { penyediaDariEnv } from "./model";
import { penyimpananSupabase } from "./penyimpanan-supabase";

export { SAPAAN } from "./agen-pendamping";

export function jalankanAgen(input: { pelangganId: string; pesan: string }): Promise<HasilAgen> {
  return layaniPelanggan({ penyimpanan: penyimpananSupabase(), penyedia: penyediaDariEnv() }, input);
}

export function jalankanPendamping(input: { tokoId: string; pesan: string }): Promise<HasilPendamping> {
  return dampingiPenjual({ penyimpanan: penyimpananSupabase(), penyedia: penyediaDariEnv() }, input);
}

export function hitungKemajuan(tokoId: string): Promise<Kemajuan> {
  return ambilKemajuan(penyimpananSupabase(), tokoId);
}
