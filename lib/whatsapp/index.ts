import "server-only";
import { hasilWajib } from "@/lib/db/galat";
import { dbServer } from "@/lib/db/klien";
import { kirimInstagram } from "@/lib/instagram";
import type { Pelanggan, Toko } from "@/lib/tipe";
import { tulisKedaluwarsa, tulisNota, tulisPenolakan, tulisUangBelumMasuk, type PesananUntukPesan } from "./pesan";

const ALAMAT_API = "https://graph.facebook.com/v27.0";
const BATAS_WAKTU_MS = 10_000;

type PelangganBertoko = Pelanggan & { toko: Toko };

async function kirimWhatsApp({ id_kanal, toko }: PelangganBertoko, isi: string, fotoUrl?: string): Promise<string> {
  const token = process.env.WA_ACCESS_TOKEN;
  if (!token || !toko.wa_phone_number_id) throw new Error("WhatsApp toko ini belum disambungkan");
  const respons = await fetch(`${ALAMAT_API}/${toko.wa_phone_number_id}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: id_kanal,
      ...(fotoUrl
        ? { type: "image", image: { link: fotoUrl, caption: isi } }
        : { type: "text", text: { body: isi, preview_url: true } }),
    }),
    signal: AbortSignal.timeout(BATAS_WAKTU_MS),
  });
  if (!respons.ok) throw new Error(`WhatsApp menolak pesan: HTTP ${respons.status}`);
  const hasil: { messages: { id: string }[] } = await respons.json();
  return hasil.messages[0].id;
}

function kirimKeKanal(pelanggan: PelangganBertoko, isi: string, fotoUrl?: string): Promise<string | null> {
  if (pelanggan.kanal === "whatsapp") return kirimWhatsApp(pelanggan, isi, fotoUrl);
  if (pelanggan.kanal !== "instagram") return Promise.resolve(null);
  if (!pelanggan.toko.ig_account_id) throw new Error("Instagram toko ini belum disambungkan");
  return kirimInstagram(pelanggan.toko.ig_account_id, pelanggan.id_kanal, isi, fotoUrl);
}

type PesanKeluar = { pelangganId: string; isi: string; fotoUrl?: string };

export async function kirimPesan({ pelangganId, isi, fotoUrl }: PesanKeluar): Promise<void> {
  const db = dbServer();
  const pelanggan = hasilWajib(
    await db.from("pelanggan").select("*, toko!inner(*)").eq("id", pelangganId).maybeSingle<PelangganBertoko>(),
    "Membaca pelanggan",
  );
  const catat = async (status_kirim: "terkirim" | "gagal", wa_message_id: string | null) => {
    const { error } = await db
      .from("pesan")
      .insert({ pelanggan_id: pelangganId, arah: "keluar", isi, status_kirim, wa_message_id, foto_url: fotoUrl ?? null });
    if (error) throw new Error(`Menyimpan pesan keluar: ${error.message}`);
  };
  let idPesanKanal: string | null;
  try {
    idPesanKanal = await kirimKeKanal(pelanggan, isi, fotoUrl);
  } catch (galat) {
    await catat("gagal", null);
    throw galat;
  }
  await catat("terkirim", idPesanKanal);
}

async function bacaPesanan(pesananId: string): Promise<PesananUntukPesan> {
  return hasilWajib(
    await dbServer()
      .from("pesanan")
      .select("*, item:pesanan_item!pesanan_item_pesanan_id_fkey(*), bukti:bukti_bayar(status), toko!inner(nama, alamat, qris_url, rekening, nama_penerima)")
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

export async function kirimUangBelumMasuk(pesananId: string): Promise<void> {
  const pesanan = await bacaPesanan(pesananId);
  await kirimPesan({ pelangganId: pesanan.pelanggan_id, isi: tulisUangBelumMasuk(pesanan) });
}

export async function kirimKedaluwarsa(pesananId: string): Promise<void> {
  const pesanan = await bacaPesanan(pesananId);
  await kirimPesan({ pelangganId: pesanan.pelanggan_id, isi: tulisKedaluwarsa(pesanan) });
}
