import { after } from "next/server";
import { jalankanBalasan } from "@/lib/pesan-masuk";
import { tanganiUpdateTelegram } from "@/lib/telegram/terima";
import { bacaUpdateTelegram, tokenRahasiaSah } from "@/lib/telegram/webhook";

export const maxDuration = 120;

export async function POST(request: Request) {
  const rahasia = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!rahasia || !tokenRahasiaSah(request.headers.get("x-telegram-bot-api-secret-token"), rahasia)) {
    return new Response(null, { status: 401 });
  }
  const update = bacaUpdateTelegram(await request.json().catch(() => null));
  if (!update) return new Response(null, { status: 200 });
  const lanjutkan = await tanganiUpdateTelegram(update);
  if (lanjutkan) after(() => jalankanBalasan([lanjutkan]));
  return new Response(null, { status: 200 });
}
