import "server-only";
import { hasilWajib } from "@/lib/db/galat";
import { dbServer } from "@/lib/db/klien";
import type { Pelanggan } from "@/lib/tipe";
import { tulisNota, tulisPenolakan, type PesananUntukPesan } from "./pesan";

const ALAMAT_API = "https://graph.facebook.com/v27.0";
const BATAS_WAKTU_MS = 10_000;

type PelangganBertoko = Pelanggan & { toko: { wa_phone_number_id: string | null } };

async function kirimWhatsApp({ id_kanal, toko }: PelangganBertoko, isi: string): Promise<string> {
  const token = process.env.WA_ACCESS_TOKEN;
  if (!token || !toko.wa_phone_number_id) throw new Error("WhatsApp toko ini belum disambungkan");
  const respons = await fetch(`${ALAMAT_API}/${toko.wa_phone_number_id}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: id_kanal,
      type: "text",
      text: { body: isi, preview_url: true },
    }),
    signal: AbortSignal.timeout(BATAS_WAKTU_MS),
  });
  if (!respons.ok) throw new Error(`WhatsApp menolak pesan: HTTP ${respons.status}`);
  const hasil: { messages: { id: string }[] } = await respons.json();
  return hasil.messages[0].id;
}

export async function kirimPesan({ pelangganId, isi }: { pelangganId: string; isi: string }): Promise<void> {
  const db = dbServer();
  const pelanggan = hasilWajib(
    await db.from("pelanggan").select("*, toko!inner(wa_phone_number_id)").eq("id", pelangganId).maybeSingle<PelangganBertoko>(),
    "Membaca pelanggan",
  );
  const catat = async (status_kirim: "terkirim" | "gagal", wa_message_id: string | null) => {
    const { error } = await db
      .from("pesan")
      .insert({ pelanggan_id: pelangganId, arah: "keluar", isi, status_kirim, wa_message_id });
    if (error) throw new Error(`Menyimpan pesan keluar: ${error.message}`);
  };
  if (pelanggan.kanal !== "whatsapp") return catat("terkirim", null);

  let waMessageId: string;
  try {
    waMessageId = await kirimWhatsApp(pelanggan, isi);
  } catch (galat) {
    await catat("gagal", null);
    throw galat;
  }
  await catat("terkirim", waMessageId);
}

async function bacaPesanan(pesananId: string): Promise<PesananUntukPesan> {
  return hasilWajib(
    await dbServer()
      .from("pesanan")
      .select("*, item:pesanan_item(*), toko!inner(nama)")
      .eq("id", pesananId)
      .maybeSingle<PesananUntukPesan>(),
    "Membaca pesanan",
  );
}

export async function kirimNota(pesananId: string): Promise<void> {
  const appUrl = process.env.APP_URL?.trim().replace(/\/$/, "");
  if (!appUrl) throw new Error("APP_URL belum diisi");
  const pesanan = await bacaPesanan(pesananId);
  await kirimPesan({ pelangganId: pesanan.pelanggan_id, isi: tulisNota(pesanan, appUrl) });
  const { error } = await dbServer().from("pesanan").update({ nota_terkirim: true }).eq("id", pesananId);
  if (error) throw new Error(`Menandai nota: ${error.message}`);
}

export async function kirimPenolakan(pesananId: string): Promise<void> {
  const pesanan = await bacaPesanan(pesananId);
  await kirimPesan({ pelangganId: pesanan.pelanggan_id, isi: tulisPenolakan(pesanan) });
}
