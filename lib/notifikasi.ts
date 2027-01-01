import "server-only";
import { sendNotification, WebPushError } from "web-push";
import { hasilWajib } from "@/lib/db/galat";
import { dbServer } from "@/lib/db/klien";
import { rupiah } from "@/lib/format";
import type { Kejadian } from "@/lib/tipe";

const RINCIAN_PENTING = /^(Waktu transfer|Pengirim|Cek uang di|Perhatikan):/;
const PANJANG_KUTIPAN = 160;
const SUDAH_MATI = [404, 410];
const LAYANAN_PUSH = /^https:\/\/([\w-]+\.)*(fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)\//;

export type Langganan = { endpoint: string; p256dh: string; auth: string };

export const alamatPushSah = (alamat: string): boolean => LAYANAN_PUSH.test(alamat);

export async function simpanLangganan(tokoId: string, langganan: Langganan): Promise<void> {
  const { error } = await dbServer()
    .from("langganan_notifikasi")
    .upsert({ ...langganan, toko_id: tokoId }, { onConflict: "endpoint" });
  if (error) throw new Error(`Menyimpan langganan notifikasi: ${error.message}`);
}

export async function hapusLangganan(tokoId: string, endpoint: string): Promise<void> {
  const { error } = await dbServer().from("langganan_notifikasi").delete().match({ toko_id: tokoId, endpoint });
  if (error) throw new Error(`Menghapus langganan notifikasi: ${error.message}`);
}

async function kirimKeToko(tokoId: string, isi: { judul: string; teks: string; alamat: string }): Promise<void> {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.APP_URL;
  if (!publicKey || !privateKey || !subject) throw new Error("Kunci notifikasi belum diisi");
  const perangkat = hasilWajib<Langganan[]>(
    await dbServer().from("langganan_notifikasi").select("endpoint, p256dh, auth").eq("toko_id", tokoId),
    "Membaca langganan notifikasi",
  );
  await Promise.all(
    perangkat.map(async ({ endpoint, p256dh, auth }) => {
      try {
        await sendNotification({ endpoint, keys: { p256dh, auth } }, JSON.stringify(isi), {
          vapidDetails: { subject, publicKey, privateKey },
          TTL: 24 * 60 * 60,
          urgency: "high",
          timeout: 10_000,
        });
      } catch (galat) {
        if (galat instanceof WebPushError && SUDAH_MATI.includes(galat.statusCode)) await hapusLangganan(tokoId, endpoint);
        else console.error("Notifikasi gagal dikirim", galat);
      }
    }),
  );
}

type Sumber = {
  toko_id: string;
  nama: string | null;
  pesan: { isi: string }[];
  pesanan: { id: string; kode: string; total: number; bukti: { temuan: string[]; dibuat_pada: string }[] }[];
};

function kutip(isi: string): string {
  return isi.length > PANJANG_KUTIPAN ? `${isi.slice(0, PANJANG_KUTIPAN - 1).trimEnd()}…` : isi;
}

export async function kabariPenjual(pelangganId: string, kejadian: Kejadian, pesananId?: string): Promise<void> {
  try {
    const { toko_id, nama, pesan, pesanan } = hasilWajib<Sumber>(
      await dbServer()
        .from("pelanggan")
        .select(
          "toko_id, nama, pesan!pesan_pelanggan_id_fkey(isi), pesanan(id, kode, total, bukti:bukti_bayar(temuan, dibuat_pada))",
        )
        .eq("id", pelangganId)
        .eq("pesan.arah", "masuk")
        .order("dibuat_pada", { referencedTable: "pesan", ascending: false })
        .limit(1, { referencedTable: "pesan" })
        .maybeSingle<Sumber>(),
      "Membaca pelanggan",
    );
    const dipesan = pesanan.find((p) => p.id === pesananId);
    if (kejadian === "perlu_dibalas" || !dipesan) {
      await kirimKeToko(toko_id, {
        judul: `${nama ?? "Pembeli"} menunggu balasan Anda`,
        teks: kutip(pesan.at(0)?.isi ?? "Buka chat"),
        alamat: `/dashboard/chat?pelanggan=${pelangganId}`,
      });
      return;
    }
    const bukti = dipesan.bukti.toSorted((a, b) => b.dibuat_pada.localeCompare(a.dibuat_pada)).at(0);
    const rincian = bukti?.temuan.filter((t) => RINCIAN_PENTING.test(t)) ?? [];
    await kirimKeToko(toko_id, {
      judul: kejadian === "bukti_masuk" ? "Bukti bayar masuk, cek uangnya" : "Pesanan baru",
      teks: [`${dipesan.kode}, ${rupiah(dipesan.total)}`, ...(kejadian === "bukti_masuk" ? rincian : [])].join("\n"),
      alamat: `/dashboard/pesanan/${dipesan.id}`,
    });
  } catch (galat) {
    console.error("Notifikasi gagal disiapkan", galat);
  }
}
