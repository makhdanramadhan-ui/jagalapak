import "server-only";
import { dbServer } from "@/lib/db/klien";
import { pelangganDari } from "@/lib/db/publik";
import { catatPesanMasuk, type LanjutkanBalasan } from "@/lib/pesan-masuk";
import { kirimTelegram, urlFotoTelegram, usernameBotTelegram } from "./index";
import type { UpdateTelegram } from "./webhook";

const PESAN_BELUM_PILIH_TOKO =
  "Halo Kak! Buka bot ini dari link toko kue Kuelola (misalnya di bio Instagram toko) supaya terhubung ke toko yang tepat ya.";
const PESAN_RIWAYAT_TOKO_BELUM_JELAS =
  "Maaf Kak, saya belum bisa memastikan toko mana yang Kakak maksud. Silakan buka lagi link toko kue yang ingin dipesan ya.";
const PESAN_TOKO_TIDAK_AKTIF =
  "Maaf Kak, toko yang terakhir Kakak buka sedang tidak aktif. Silakan buka link toko kue lain yang ingin dipesan ya.";

type KandidatTokoTelegram = {
  toko_id: string;
  terakhir_pesan: string;
  toko: { status: string };
};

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
    const { data: diubah, error: galatUbah } = await db
      .from("pelanggan")
      .update({ terakhir_pesan: update.waktu ?? new Date().toISOString() })
      .eq("id", pelanggan.id)
      .eq("toko_id", toko.id)
      .select("id")
      .maybeSingle<{ id: string }>();
    if (galatUbah) throw new Error(`Memperbarui toko terakhir Telegram: ${galatUbah.message}`);
    if (!diubah) throw new Error("Pelanggan Telegram tidak ditemukan saat memperbarui toko terakhir");
    const namaToko = toko.nama ?? "toko kue ini";
    return async () => {
      await kirimTelegram(
        update.chatId,
        `Halo Kak! Saya asisten AI ${namaToko}. Silakan tanya menu, harga, stok, atau langsung pesan kue di sini ya.`,
      );
    };
  }

  const { data: kandidat, error } = await db
    .from("pelanggan")
    .select("toko_id, terakhir_pesan, toko!inner(status)")
    .eq("kanal", "telegram")
    .eq("id_kanal", update.chatId)
    .not("terakhir_pesan", "is", null)
    .order("terakhir_pesan", { ascending: false })
    .limit(2)
    .returns<KandidatTokoTelegram[]>();
  if (error) throw new Error(`Mencari toko terakhir Telegram: ${error.message}`);

  const [terakhir, sebelumnya] = kandidat ?? [];
  if (!terakhir) {
    return async () => {
      await kirimTelegram(update.chatId, PESAN_BELUM_PILIH_TOKO);
    };
  }
  if (
    sebelumnya &&
    new Date(sebelumnya.terakhir_pesan).getTime() === new Date(terakhir.terakhir_pesan).getTime()
  ) {
    return async () => {
      await kirimTelegram(update.chatId, PESAN_RIWAYAT_TOKO_BELUM_JELAS);
    };
  }
  if (terakhir.toko?.status !== "aktif") {
    return async () => {
      await kirimTelegram(update.chatId, PESAN_TOKO_TIDAK_AKTIF);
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
