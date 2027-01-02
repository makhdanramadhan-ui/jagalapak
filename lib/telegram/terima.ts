import "server-only";
import { dbServer } from "@/lib/db/klien";
import { akunDariTelegram, buatTautanTelegram } from "@/lib/db/pembeli";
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
  toko: { status: string; nama: string | null; slug: string | null };
};

function urlDasar(): string {
  return (process.env.APP_URL || "https://kuelola.vercel.app").trim().replace(/\/$/, "");
}

async function kirimLinkVerifikasi(chatId: string, tokoId: string, tokoSlug: string, namaToko: string, namaTg?: string) {
  const kode = await buatTautanTelegram(chatId, tokoId, namaTg ?? "");
  const link = `${urlDasar()}/toko/${tokoSlug}/masuk?tg=${kode}`;
  await kirimTelegram(
    chatId,
    `Halo Kak! Supaya pesanan Kakak di ${namaToko} tercatat di akun Kakak dan bisa pantau status/refund di web, masuk dulu pakai Google (dan buat username unik kalau belum punya) lewat link ini:\n${link}\n\nSetelah selesai, langsung chat lagi di sini ya!`,
  );
}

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
    if (!toko || !toko.slug) {
      return async () => {
        await kirimTelegram(update.chatId, "Maaf Kak, toko itu belum buka atau tautannya tidak ditemukan.");
      };
    }

    const akun = await akunDariTelegram(update.chatId);
    const namaPelanggan = akun ? `@${akun.username}` : update.nama;
    const pelanggan = await pelangganDari(toko.id, "telegram", update.chatId, namaPelanggan);
    const { data: diubah, error: galatUbah } = await db
      .from("pelanggan")
      .update({
        terakhir_pesan: update.waktu ?? new Date().toISOString(),
        ...(akun ? { user_id: akun.user_id, nama: `@${akun.username}` } : {}),
      })
      .eq("id", pelanggan.id)
      .eq("toko_id", toko.id)
      .select("id")
      .maybeSingle<{ id: string }>();
    if (galatUbah) throw new Error(`Memperbarui toko terakhir Telegram: ${galatUbah.message}`);
    if (!diubah) throw new Error("Pelanggan Telegram tidak ditemukan saat memperbarui toko terakhir");

    const namaToko = toko.nama ?? "toko kue ini";
    const slugToko = toko.slug;
    if (!akun) {
      return async () => {
        await kirimLinkVerifikasi(update.chatId, toko.id, slugToko, namaToko, update.nama);
      };
    }
    return async () => {
      await kirimTelegram(
        update.chatId,
        `Halo Kak @${akun.username}! Saya asisten AI ${namaToko}. Silakan tanya menu, harga, stok, atau langsung pesan kue di sini ya.`,
      );
    };
  }

  const { data: kandidat, error } = await db
    .from("pelanggan")
    .select("toko_id, terakhir_pesan, toko!inner(status, nama, slug)")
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
  if (terakhir.toko?.status !== "aktif" || !terakhir.toko.slug) {
    return async () => {
      await kirimTelegram(update.chatId, PESAN_TOKO_TIDAK_AKTIF);
    };
  }

  const akun = await akunDariTelegram(update.chatId);
  if (!akun) {
    const namaToko = terakhir.toko.nama ?? "toko kue ini";
    const slugToko = terakhir.toko.slug;
    return async () => {
      await kirimLinkVerifikasi(update.chatId, terakhir.toko_id, slugToko, namaToko, update.nama);
    };
  }

  await db
    .from("pelanggan")
    .update({ user_id: akun.user_id, nama: `@${akun.username}` })
    .eq("toko_id", terakhir.toko_id)
    .eq("kanal", "telegram")
    .eq("id_kanal", update.chatId);

  const foto = update.fileId ? await urlFotoTelegram(update.fileId).catch(() => undefined) : undefined;
  return catatPesanMasuk(
    terakhir.toko_id,
    "telegram",
    {
      id: update.id,
      dari: update.chatId,
      nama: `@${akun.username}`,
      teks: update.teks,
      foto,
      waktu: update.waktu,
    },
    usernameBotTelegram(),
  );
}
