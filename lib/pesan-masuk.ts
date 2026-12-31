import "server-only";
import { jalankanAgen } from "@/lib/agen";
import { bacaGambarMasuk, type Gambar } from "@/lib/db/gambar";
import { pelangganDari, simpanPesanMasuk } from "@/lib/db/publik";
import { kabariPenjual } from "@/lib/notifikasi";
import { terimaBukti } from "@/lib/pembayaran";
import type { HasilAgen, Kanal } from "@/lib/tipe";
import { kirimPesan } from "@/lib/whatsapp";

const BATAS_PANJANG = 1000;
const BATAS_UNDUH_MS = 15_000;
const MINTA_KETIK = "Maaf Kak, saya baru bisa membaca tulisan. Boleh diketik saja pesannya?";
const PESAN_BUKAN_TEKS = "[Pelanggan mengirim suara atau file]";
export const PESAN_FOTO = "Mengirim foto";

type PesanKanal = { id: string; dari: string; nama: string | undefined; teks: string | null; foto?: string };

export type LanjutkanBalasan = () => Promise<void>;

export async function sampaikan(pelangganId: string, { balasan, fotoUrl, kejadian, pesananId }: HasilAgen): Promise<void> {
  if (kejadian) await kabariPenjual(pelangganId, kejadian, pesananId);
  if (balasan) await kirimPesan({ pelangganId, isi: balasan, fotoUrl });
}

export async function jawabTeks(pelangganId: string, pesan: string): Promise<void> {
  await sampaikan(pelangganId, await jalankanAgen({ pelangganId, pesan }));
}

export async function jawabFoto(pelangganId: string, gambar: Gambar): Promise<void> {
  await sampaikan(pelangganId, await terimaBukti(pelangganId, gambar));
}

async function unduh(alamat: string): Promise<Gambar> {
  const respons = await fetch(alamat, { signal: AbortSignal.timeout(BATAS_UNDUH_MS) });
  if (!respons.ok) throw new Error(`Mengunduh foto pelanggan: HTTP ${respons.status}`);
  return bacaGambarMasuk(await respons.blob());
}

export async function catatPesanMasuk(
  tokoId: string,
  kanal: Kanal,
  pesan: PesanKanal,
): Promise<LanjutkanBalasan | null> {
  const pelanggan = await pelangganDari(tokoId, kanal, pesan.dari, pesan.nama);
  const { foto } = pesan;
  const isi = foto ? PESAN_FOTO : (pesan.teks?.slice(0, BATAS_PANJANG) ?? PESAN_BUKAN_TEKS);
  if (!(await simpanPesanMasuk(pelanggan.id, isi, pesan.id))) return null;

  return async () => {
    if (foto) return jawabFoto(pelanggan.id, await unduh(foto));
    if (pesan.teks !== null) return jawabTeks(pelanggan.id, isi);
    if (!pelanggan.perlu_dibalas) await kirimPesan({ pelangganId: pelanggan.id, isi: MINTA_KETIK });
  };
}

export async function jalankanBalasan(balasan: LanjutkanBalasan[]): Promise<void> {
  const hasil = await Promise.allSettled(balasan.map((lanjutkan) => lanjutkan()));
  for (const h of hasil) if (h.status === "rejected") console.error("Balasan otomatis gagal", h.reason);
}
