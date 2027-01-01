import "server-only";
import { dbServer } from "@/lib/db/klien";
import { catatPesanMasuk, type LanjutkanBalasan } from "@/lib/pesan-masuk";
import type { PesanWhatsApp } from "./webhook";

export async function catatPesanWhatsApp(pesan: PesanWhatsApp): Promise<LanjutkanBalasan | null> {
  const { data: toko, error } = await dbServer()
    .from("toko")
    .select("id")
    .eq("wa_phone_number_id", pesan.phoneNumberId)
    .eq("status", "aktif")
    .maybeSingle<{ id: string }>();
  if (error) throw new Error(`Mencari toko WhatsApp: ${error.message}`);
  return toko && catatPesanMasuk(toko.id, "whatsapp", pesan, pesan.phoneNumberId);
}
