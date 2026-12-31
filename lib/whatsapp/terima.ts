import "server-only";
import { jalankanAgen } from "@/lib/agen";
import { dbServer } from "@/lib/db/klien";
import { pelangganDari, simpanPesanMasuk } from "@/lib/db/publik";
import { kirimPesan } from ".";
import type { PesanWhatsApp } from "./webhook";

const BATAS_PANJANG = 1000;
const MINTA_KETIK = "Maaf Kak, saya baru bisa membaca tulisan. Boleh diketik saja pesannya?";
const PESAN_BUKAN_TEKS = "[Pelanggan mengirim foto, suara, atau file]";

export async function catatPesanWhatsApp(pesan: PesanWhatsApp): Promise<(() => Promise<void>) | null> {
  const { data: toko, error } = await dbServer()
    .from("toko")
    .select("id")
    .eq("wa_phone_number_id", pesan.phoneNumberId)
    .eq("status", "aktif")
    .maybeSingle<{ id: string }>();
  if (error) throw new Error(`Mencari toko WhatsApp: ${error.message}`);
  if (!toko) return null;

  const pelanggan = await pelangganDari(toko.id, "whatsapp", pesan.dari, pesan.nama);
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
