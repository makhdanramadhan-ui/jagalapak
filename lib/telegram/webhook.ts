import { timingSafeEqual } from "node:crypto";

export type UpdateTelegram =
  | {
      jenis: "mulai";
      id: string;
      chatId: string;
      nama?: string;
      slug: string;
      waktu?: string;
    }
  | {
      jenis: "pesan";
      id: string;
      chatId: string;
      nama?: string;
      teks: string | null;
      fileId?: string;
      waktu?: string;
    };

type FotoTelegram = { file_id?: string; file_size?: number };

type PayloadTelegram = {
  message?: {
    message_id?: number;
    date?: number;
    chat?: { id?: number | string; type?: string };
    from?: { first_name?: string; last_name?: string; username?: string; is_bot?: boolean };
    text?: string;
    caption?: string;
    photo?: FotoTelegram[];
  };
};

export function tokenRahasiaSah(header: string | null, rahasia: string): boolean {
  if (!header || !rahasia) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(rahasia);
  return a.length === b.length && timingSafeEqual(a, b);
}

function namaPengirim(from?: { first_name?: string; last_name?: string; username?: string }): string | undefined {
  if (!from) return undefined;
  const gabung = [from.first_name, from.last_name].filter(Boolean).join(" ").trim();
  return gabung || (from.username ? `@${from.username}` : undefined);
}

export function bacaUpdateTelegram(payload: unknown): UpdateTelegram | null {
  const pesan = (payload as PayloadTelegram | null)?.message;
  if (!pesan || pesan.from?.is_bot) return null;
  if (pesan.chat?.type && pesan.chat.type !== "private") return null;
  const chatId = pesan.chat?.id !== undefined ? String(pesan.chat.id) : "";
  const id = pesan.message_id !== undefined ? `tg_${chatId}_${pesan.message_id}` : "";
  if (!chatId || !id) return null;

  const nama = namaPengirim(pesan.from);
  const waktu = typeof pesan.date === "number" ? new Date(pesan.date * 1000).toISOString() : undefined;
  const teksMentah = pesan.text?.trim();
  if (teksMentah) {
    const cocokStart = /^\/start(?:@\w+)?(?:\s+([a-z0-9-]+))?$/i.exec(teksMentah);
    if (cocokStart) {
      return {
        jenis: "mulai",
        id,
        chatId,
        nama,
        slug: (cocokStart[1] ?? "").toLowerCase(),
        ...(waktu ? { waktu } : {}),
      };
    }
  }

  const fotoTerbesar = pesan.photo?.length ? pesan.photo[pesan.photo.length - 1]?.file_id : undefined;
  const teks = teksMentah ?? (fotoTerbesar ? pesan.caption?.trim() ?? null : null);

  return { jenis: "pesan", id, chatId, nama, teks, fileId: fotoTerbesar, waktu };
}
