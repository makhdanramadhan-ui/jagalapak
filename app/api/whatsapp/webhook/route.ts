import { after } from "next/server";
import { jalankanBalasan } from "@/lib/pesan-masuk";
import { catatPesanWhatsApp } from "@/lib/whatsapp/terima";
import { pesanDariPayload, tandaTanganSah } from "@/lib/whatsapp/webhook";

export const maxDuration = 120;

export function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const token = process.env.WA_VERIFY_TOKEN;
  const cocok = token && searchParams.get("hub.mode") === "subscribe" && searchParams.get("hub.verify_token") === token;
  return cocok ? new Response(searchParams.get("hub.challenge")) : new Response(null, { status: 403 });
}

export async function POST(request: Request) {
  const isi = await request.text();
  const rahasia = process.env.WA_APP_SECRET;
  if (!rahasia || !tandaTanganSah(isi, request.headers.get("x-hub-signature-256"), rahasia)) {
    return new Response(null, { status: 401 });
  }
  const balas = (await Promise.all(pesanDariPayload(JSON.parse(isi)).map(catatPesanWhatsApp))).filter((b) => b !== null);
  after(() => jalankanBalasan(balas));
  return new Response(null, { status: 200 });
}
