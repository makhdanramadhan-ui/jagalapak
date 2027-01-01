import "server-only";

const ALAMAT_API = "https://api.telegram.org";
const BATAS_WAKTU_MS = 10_000;

export function usernameBotTelegram(): string {
  return (process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || "Kuelolabot").replace(/^@/, "");
}

export function tautanTelegram(slug: string): string {
  return `https://t.me/${usernameBotTelegram()}?start=${encodeURIComponent(slug)}`;
}

function tokenBot(): string {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) throw new Error("Telegram bot belum disambungkan");
  return token;
}

export async function kirimTelegram(chatId: string, isi: string, fotoUrl?: string): Promise<string> {
  const token = tokenBot();
  const metode = fotoUrl ? "sendPhoto" : "sendMessage";
  const body = fotoUrl
    ? { chat_id: chatId, photo: fotoUrl, caption: isi.slice(0, 1024) }
    : { chat_id: chatId, text: isi.slice(0, 4096) };

  const respons = await fetch(`${ALAMAT_API}/bot${token}/${metode}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(BATAS_WAKTU_MS),
  });
  if (!respons.ok) throw new Error(`Telegram menolak pesan: HTTP ${respons.status}`);
  const hasil = (await respons.json()) as { ok: boolean; result?: { message_id: number } };
  if (!hasil.ok || !hasil.result) throw new Error("Telegram menolak pesan");
  return String(hasil.result.message_id);
}

export async function urlFotoTelegram(fileId: string): Promise<string> {
  const token = tokenBot();
  const respons = await fetch(`${ALAMAT_API}/bot${token}/getFile?file_id=${encodeURIComponent(fileId)}`, {
    signal: AbortSignal.timeout(BATAS_WAKTU_MS),
  });
  if (!respons.ok) throw new Error(`Telegram getFile gagal: HTTP ${respons.status}`);
  const hasil = (await respons.json()) as { ok: boolean; result?: { file_path?: string } };
  const filePath = hasil.result?.file_path;
  if (!hasil.ok || !filePath) throw new Error("Foto Telegram tidak ditemukan");
  return `${ALAMAT_API}/file/bot${token}/${filePath}`;
}
