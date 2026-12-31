import "server-only";
import { jalankanAgen } from "@/lib/agen";
import { pelangganDari, simpanPesanMasuk } from "@/lib/db/publik";
import type { Kanal } from "@/lib/tipe";
import { kirimPesan } from "@/lib/whatsapp";

const BATAS_PANJANG = 1000;
const MINTA_KETIK = "Maaf Kak, saya baru bisa membaca tulisan. Boleh diketik saja pesannya?";
const PESAN_BUKAN_TEKS = "[Pelanggan mengirim foto, suara, atau file]";

type PesanKanal = { id: string; dari: string; nama: string | undefined; teks: string | null };

export type LanjutkanBalasan = () => Promise<void>;

export async function catatPesanMasuk(
  tokoId: string,
  kanal: Kanal,
  pesan: PesanKanal,
): Promise<LanjutkanBalasan | null> {
  const pelanggan = await pelangganDari(tokoId, kanal, pesan.dari, pesan.nama);
  const isi = pesan.teks?.slice(0, BATAS_PANJANG) ?? PESAN_BUKAN_TEKS;
  if (!(await simpanPesanMasuk(pelanggan.id, isi, pesan.id))) return null;

  return async () => {
    if (pesan.teks === null) {
      if (!pelanggan.perlu_dibalas) await kirimPesan({ pelangganId: pelanggan.id, isi: MINTA_KETIK });
      return;
    }
    const { balasan } = await jalankanAgen({ pelangganId: pelanggan.id, pesan: isi });
    if (balasan) await kirimPesan({ pelangganId: pelanggan.id, isi: balasan });
  };
}

export async function jalankanBalasan(balasan: LanjutkanBalasan[]): Promise<void> {
  const hasil = await Promise.allSettled(balasan.map((lanjutkan) => lanjutkan()));
  for (const h of hasil) if (h.status === "rejected") console.error("Balasan otomatis gagal", h.reason);
}
