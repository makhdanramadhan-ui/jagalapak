import "server-only";
import { jalankanAgen } from "@/lib/agen";
import { bacaGambarMasuk, type Gambar } from "@/lib/db/gambar";
import { dbServer } from "@/lib/db/klien";
import { pelangganDari, simpanPesanMasuk, type SumberPesan } from "@/lib/db/publik";
import { kabariPenjual } from "@/lib/notifikasi";
import { terimaBukti, laporkanFoto } from "@/lib/pembayaran";
import type { HasilAgen, Kanal } from "@/lib/tipe";
import { kirimPesan } from "@/lib/whatsapp";

const BATAS_PANJANG = 1000;
const BATAS_UNDUH_MS = 15_000;
const MINTA_KETIK = "Maaf Kak, saya baru bisa membaca tulisan. Boleh diketik saja pesannya?";
const PESAN_BUKAN_TEKS = "[Pelanggan mengirim suara atau file]";
export const PESAN_FOTO = "Mengirim foto";

type PesanKanal = { id: string; dari: string; nama: string | undefined; teks: string | null; foto?: string; waktu?: string; mediaId?: string };

export type LanjutkanBalasan = () => Promise<void>;

export async function sampaikan(
  pelangganId: string,
  { balasan, fotoUrl, kejadian, pesananId }: HasilAgen,
  periksaModeAi = false,
): Promise<void> {
  if (kejadian) await kabariPenjual(pelangganId, kejadian, pesananId);
  if (!balasan) return;
  if (periksaModeAi && kejadian !== "perlu_dibalas") {
    const { data, error } = await dbServer().rpc("boleh_balas_ai_v3", { p_pelanggan_id: pelangganId });
    if (error || data !== true) return;
  }
  await kirimPesan({ pelangganId, isi: balasan, fotoUrl });
}

export async function jawabTeks(pelangganId: string, pesan: string): Promise<void> {
  await sampaikan(pelangganId, await jalankanAgen({ pelangganId, pesan }), true);
}

export async function jawabFoto(pelangganId: string, gambar: Gambar, sumber: SumberPesan): Promise<void> {
  await sampaikan(pelangganId, await terimaBukti(pelangganId, gambar, sumber));
}

async function unduh(alamat: string, mediaId?: string): Promise<Gambar> {
  const headers = new Headers();
  if (mediaId) {
    if (!process.env.WA_ACCESS_TOKEN) throw new Error("Kanal belum tersedia");
    headers.set("Authorization", "Bearer " + process.env.WA_ACCESS_TOKEN);
    const meta = await fetch("https://graph.facebook.com/v27.0/" + mediaId,
      { headers, signal: AbortSignal.timeout(BATAS_UNDUH_MS), redirect: "error" });
    if (!meta.ok) throw new Error("Media tidak tersedia");
    const url = new URL((await meta.json()).url);
    if (url.protocol !== "https:" || url.hostname !== "lookaside.fbsbx.com") throw new Error("Alamat media tidak sah");
    alamat = url.href;
  }
  const respons = await fetch(alamat, { headers, redirect: "error", signal: AbortSignal.timeout(BATAS_UNDUH_MS) });
  if (!respons.ok) throw new Error(`Mengunduh foto pelanggan: HTTP ${respons.status}`);
  return bacaGambarMasuk(await respons.blob());
}

export async function catatPesanMasuk(
  tokoId: string,
  kanal: Kanal,
  pesan: PesanKanal,
  akun: string,
): Promise<LanjutkanBalasan | null> {
  const pelanggan = await pelangganDari(tokoId, kanal, pesan.dari, pesan.nama);
  const { foto } = pesan;
  const isi = foto || pesan.mediaId ? PESAN_FOTO : (pesan.teks?.slice(0, BATAS_PANJANG) ?? PESAN_BUKAN_TEKS);
  const sumber = await simpanPesanMasuk(pelanggan.id, isi, {
    id: pesan.id, waktu: pesan.waktu, akun: `${kanal}:${akun}`,
  }, Boolean(foto || pesan.mediaId));
  if (!sumber) return null;

  return async () => {
    if (foto || pesan.mediaId) {
      const gambar = await unduh(foto ?? "", pesan.mediaId).catch(() => null);
      if (!gambar) {
        await laporkanFoto(tokoId, sumber, [], null, "unduh_gagal");
        return;
      }
      return jawabFoto(pelanggan.id, gambar, sumber);
    }
    if (pesan.teks !== null) return jawabTeks(pelanggan.id, isi);
    const manualAktif =
      pelanggan.mode_percakapan === "manual" &&
      Boolean(pelanggan.manual_sampai) &&
      Date.parse(pelanggan.manual_sampai!) > Date.now();
    if (!pelanggan.perlu_dibalas && pelanggan.mode_percakapan !== "menunggu_penjual" && !manualAktif) {
      await kirimPesan({ pelangganId: pelanggan.id, isi: MINTA_KETIK });
    }
  };
}

export async function jalankanBalasan(balasan: LanjutkanBalasan[]): Promise<void> {
  for (const lanjutkan of balasan) {
    await lanjutkan().catch(() => console.error("Balasan otomatis gagal"));
  }
}
