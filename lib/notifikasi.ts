import "server-only";
import { sendNotification, WebPushError } from "web-push";
import { hasilWajib } from "@/lib/db/galat";
import { dbServer } from "@/lib/db/klien";
import type { KategoriNotifikasi, Kejadian, Toko } from "@/lib/tipe";

const KATEGORI: Record<Kejadian, KategoriNotifikasi> = {
  pesanan_baru: "pesanan",
  bukti_masuk: "pembayaran",
  perlu_dibalas: "percakapan",
};
const SUDAH_MATI = [404, 410];
const LAYANAN_PUSH = /^https:\/\/([\w-]+\.)*(fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)\//;

export type Langganan = { endpoint: string; p256dh: string; auth: string };

export const alamatPushSah = (alamat: string): boolean => LAYANAN_PUSH.test(alamat);

async function hapusLangganan(tokoId: string, endpoint: string): Promise<void> {
  const { error } = await dbServer().from("langganan_notifikasi").delete().match({ toko_id: tokoId, endpoint });
  if (error) throw new Error(`Menghapus langganan notifikasi: ${error.message}`);
}

async function kirimKeToko(tokoId: string, isi: { judul: string; teks: string; alamat: string }): Promise<void> {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.APP_URL;
  if (!publicKey || !privateKey || !subject) throw new Error("Kunci notifikasi belum diisi");
  const perangkat = hasilWajib<Langganan[]>(
    await dbServer().from("langganan_notifikasi").select("endpoint, p256dh, auth").eq("toko_id", tokoId).eq("aktif", true),
    "Membaca langganan notifikasi",
  );
  await Promise.all(
    perangkat.map(async ({ endpoint, p256dh, auth }) => {
      try {
        await sendNotification({ endpoint, keys: { p256dh, auth } }, JSON.stringify(isi), {
          vapidDetails: { subject, publicKey, privateKey },
          TTL: 60,
          urgency: "high",
          timeout: 10_000,
        });
      } catch (galat) {
        if (galat instanceof WebPushError && SUDAH_MATI.includes(galat.statusCode)) await hapusLangganan(tokoId, endpoint);
        else console.error("Notifikasi gagal dikirim", galat instanceof WebPushError ? galat.statusCode : "gangguan");
      }
    }),
  );
}

export async function kabariPenjual(pelangganId: string, kejadian: Kejadian, pesananId?: string): Promise<void> {
  void pesananId;
  try {
    const { data, error } = await dbServer().from("pelanggan").select("toko_id")
      .eq("id", pelangganId).neq("kanal", "uji").maybeSingle<{ toko_id: string }>();
    if (error) throw new Error();
    if (!data) return;
    const { data: toko, error: galatToko } = await dbServer().from("toko").select("preferensi_push")
      .eq("id", data.toko_id).maybeSingle<Pick<Toko, "preferensi_push">>();
    if (galatToko) throw new Error();
    if (toko?.preferensi_push?.[KATEGORI[kejadian]] === false) return;
    await kirimKeToko(data.toko_id, {
      judul: "Kuelola", teks: "Ada kabar baru di dashboard.", alamat: "/dashboard/notifikasi",
    });
  } catch {
    console.error("Notifikasi gagal disiapkan");
  }
}

export function kategoriPreferensi(kategori: string): KategoriNotifikasi {
  if (/^(bukti|sengketa|refund|kirim_instruksi)/.test(kategori)) return "pembayaran";
  if (/^(perlu_dibalas|kirim_balasan|percakapan)/.test(kategori)) return "percakapan";
  return "pesanan";
}

type PengingatBaris = {
  id: string;
  toko_id: string;
  kategori: string;
  pesanan_id: string | null;
  pelanggan_id: string | null;
  pengingat_ke: number;
  preferensi_push: Toko["preferensi_push"] | null;
};

export async function prosesPengingatNotifikasi(): Promise<void> {
  const daftar = hasilWajib<PengingatBaris[]>(
    await dbServer().rpc("proses_pengingat_notifikasi_v3", {}),
    "Memproses pengingat notifikasi",
  );
  if (!daftar?.length) return;
  await Promise.allSettled(
    daftar.map(async (item) => {
      const kat = kategoriPreferensi(item.kategori);
      if (item.preferensi_push?.[kat] === false) return;
      const alamat = item.pesanan_id
        ? `/dashboard/pesanan/${item.pesanan_id}`
        : item.pelanggan_id
          ? `/dashboard/chat?pelanggan=${item.pelanggan_id}`
          : "/dashboard/notifikasi";
      await kirimKeToko(item.toko_id, {
        judul: "Pengingat Kuelola",
        teks: `Masih ada ${item.kategori.replaceAll("_", " ")} yang perlu ditindaklanjuti.`,
        alamat,
      });
    }),
  );
}
