import "server-only";
import { pesanMasuk, potongPesan, type PesanInstagram } from "./pesan";

const ALAMAT_API = "https://graph.facebook.com/v27.0";
const BATAS_WAKTU_MS = 10_000;
const KOLOM = "messages.limit(10){id,created_time,from,message,attachments}";

async function panggil(jalur: string, isi?: object): Promise<unknown> {
  const token = process.env.IG_ACCESS_TOKEN;
  if (!token) throw new Error("IG_ACCESS_TOKEN belum diisi");
  const respons = await fetch(`${ALAMAT_API}/${jalur}`, {
    method: isi ? "POST" : "GET",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: isi ? JSON.stringify(isi) : undefined,
    signal: AbortSignal.timeout(BATAS_WAKTU_MS),
  });
  if (!respons.ok) throw new Error(`Instagram menolak permintaan: HTTP ${respons.status}`);
  return respons.json();
}

export async function ambilPesanInstagram(akunToko: string, sejak: Date): Promise<PesanInstagram[]> {
  const kueri = new URLSearchParams({ platform: "instagram", fields: KOLOM });
  return pesanMasuk(await panggil(`${akunToko}/conversations?${kueri}`), akunToko, sejak);
}

export async function kirimInstagram(akunToko: string, penerima: string, isi: string, fotoUrl?: string): Promise<string> {
  let sebagian = false;
  if (fotoUrl) {
    const attachment = { type: "image", payload: { url: fotoUrl } };
    await panggil(`${akunToko}/messages`, { recipient: { id: penerima }, message: { attachment } });
    sebagian = true;
  }
  let id = "";
  for (const text of potongPesan(isi)) {
    try {
      const hasil = await panggil(`${akunToko}/messages`, { recipient: { id: penerima }, message: { text } });
      id = (hasil as { message_id: string }).message_id;
      if (!id) throw new Error("Konfirmasi Instagram tidak lengkap");
      sebagian = true;
    } catch (galat) {
      if (sebagian) throw new Error("Pesan Instagram baru terkirim sebagian");
      throw galat;
    }
  }
  return id;
}
