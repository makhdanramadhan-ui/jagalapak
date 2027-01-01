import "server-only";
import { dbServer } from "@/lib/db/klien";
import { pelangganDari } from "@/lib/db/publik";
import { catatPesanMasuk, type LanjutkanBalasan } from "@/lib/pesan-masuk";
import { kirimTelegram, urlFotoTelegram, usernameBotTelegram } from "./index";
import type { UpdateTelegram } from "./webhook";

const PESAN_BELUM_PILIH_TOKO =
  "Halo Kak! Buka bot ini dari link toko kue Kuelola (misalnya di bio Instagram toko) supaya terhubung ke toko yang tepat ya.";

export async function tanganiUpdateTelegram(update: UpdateTelegram): Promise<LanjutkanBalasan | null> {
  const db = dbServer();

  if (update.jenis === "mulai") {
    if (!update.slug) {
      return async () => {
        await kirimTelegram(update.chatId, PESAN_BELUM_PILIH_TOKO);
      };
    }
    const { data: toko, error } = await db
      .from("toko")
      .select("id, nama, slug")
      .eq("slug", update.slug)
      .eq("status", "aktif")
      .maybeSingle<{ id: string; nama: string | null; slug: string | null }>();
    if (error) throw new Error(`Mencari toko Telegram: ${error.message}`);
    if (!toko) {
      return async () => {
        await kirimTelegram(update.chatId, "Maaf Kak, toko itu belum buka atau tautannya tidak ditemukan.");
      };
    }
    const pelanggan = await pelangganDari(toko.id, "telegram", update.chatId, update.nama);
    await db.from("pelanggan").update({ terakhir_pesan: new Date().toISOString() }).eq("id", pelanggan.id);
    const namaToko = toko.nama ?? "toko kue ini";
    return async () => {
      await kirimTelegram(
        update.chatId,
        `Halo Kak! Saya asisten AI ${namaToko}. Silakan tanya menu, harga, stok, atau langsung pesan kue di sini ya.`,
      );
    };
  }

  const { data: terakhir, error } = await db
    .from("pelanggan")
    .select("toko_id, toko!inner(status)")
    .eq("kanal", "telegram")
    .eq("id_kanal", update.chatId)
    .eq("toko.status", "aktif")
    .order("terakhir_pesan", { ascending: false })
    .limit(1)
    .maybeSingle<{ toko_id: string }>();
  if (error) throw new Error(`Mencari toko terakhir Telegram: ${error.message}`);

  if (!terakhir) {
    return async () => {
      await kirimTelegram(update.chatId, PESAN_BELUM_PILIH_TOKO);
    };
  }

  const foto = update.fileId ? await urlFotoTelegram(update.fileId).catch(() => undefined) : undefined;
  return catatPesanMasuk(
    terakhir.toko_id,
    "telegram",
    {
      id: update.id,
      dari: update.chatId,
      nama: update.nama,
      teks: update.teks,
      foto,
      waktu: update.waktu,
    },
    usernameBotTelegram(),
  );
}
