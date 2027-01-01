import "server-only";
import { catatPesanMasuk, type LanjutkanBalasan } from "@/lib/pesan-masuk";
import type { Toko } from "@/lib/tipe";
import { ambilPesanInstagram } from ".";

const JENDELA_BALAS_MS = 23 * 60 * 60 * 1000;

export async function catatPesanInstagram(toko: Toko, akunToko: string): Promise<LanjutkanBalasan[]> {
  const pesan = await ambilPesanInstagram(akunToko, new Date(Date.now() - JENDELA_BALAS_MS));
  const balasan: LanjutkanBalasan[] = [];
  for (const p of pesan) {
    const lanjutkan = await catatPesanMasuk(toko.id, "instagram", p, akunToko);
    if (lanjutkan) balasan.push(lanjutkan);
  }
  return balasan;
}
