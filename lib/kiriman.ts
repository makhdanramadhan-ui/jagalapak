import "server-only";
import { tujuanBayar } from "@/lib/agen/tagihan";
import { hasilWajib } from "@/lib/db/galat";
import { dbServer } from "@/lib/db/klien";
import { rpcV2 } from "@/lib/db/v2";
import { rupiah } from "@/lib/format";
import type { Kanal, Pelanggan, Toko } from "@/lib/tipe";
import { kirimKeKanal } from "@/lib/whatsapp";

type Kiriman = {
  id: string;
  toko: string;
  pelanggan: string;
  kanal: Kanal;
  sewa: string;
  kode?: string;
  jenis: "kirim_instruksi" | "kirim_nota" | "kirim_balasan";
  total?: number;
  durasi?: number;
  tujuan?: Pick<Toko, "qris_url" | "rekening" | "nama_penerima">;
  token?: string | null;
  isi?: string | null;
};

export function susunInstruksi(
  kode: string,
  total: number,
  durasiDetik: number,
  tujuanSnapshot: Pick<Toko, "qris_url" | "rekening" | "nama_penerima">,
): { isi: string; foto?: string } {
  const tujuan = tujuanBayar(tujuanSnapshot);
  if (!tujuan.length) throw new Error("Tujuan belum tersedia");
  const durasi = durasiDetik === 120 ? "2 menit" : "3 jam";
  const isi = [
    `Pesanan ${kode} disetujui. Pembayaran ${rupiah(total)}.`,
    ...tujuan,
    `Kirim foto bukti pembayaran untuk ${kode} di sini dalam ${durasi} sejak pesan ini terkirim, Kak.`,
  ].join("\n");
  return { isi, foto: tujuanSnapshot.qris_url ?? undefined };
}

function susun(j: Kiriman): { isi: string; foto?: string } {
  if (j.jenis === "kirim_balasan") {
    const isi = j.isi?.trim();
    if (!isi) throw new Error("Isi balasan kosong");
    return { isi };
  }
  if (j.jenis === "kirim_nota") {
    const url = process.env.APP_URL?.trim().replace(/\/$/, "");
    if (!url || !j.token || j.kanal === "uji") throw new Error("Nota tidak tersedia");
    return { isi: `Pesanan ${j.kode} selesai dan lunas. Total ${rupiah(j.total ?? 0)}. Terima kasih, Kak!\nNota: ${url}/nota/${j.token}` };
  }
  return susunInstruksi(j.kode ?? "", j.total ?? 0, j.durasi ?? 0, j.tujuan!);
}

async function prosesSatu(): Promise<void> {
  const j = await rpcV2<Kiriman>("klaim_kiriman_v2", {}, "Mengambil antrean pengiriman");
  if (!j.id) return;
  let isi = "";
  let foto: string | undefined;
  let eksternal: string | null = null;
  let hasil: "ditolak" | "tak_pasti" | "sukses" = "ditolak";
  try {
    ({ isi, foto } = susun(j));
    const pelanggan = hasilWajib(await dbServer().from("pelanggan").select("*, toko!inner(*)")
      .match({ id: j.pelanggan, toko_id: j.toko, kanal: j.kanal })
      .single<Pelanggan & { toko: Toko }>(), "Membaca penerima");
    // Web/uji dikomit bersamaan dengan status pengiriman di RPC hasil.
    if (j.kanal === "instagram" || j.kanal === "whatsapp" || j.kanal === "telegram") {
      hasil = "tak_pasti";
      eksternal = await kirimKeKanal(pelanggan, isi, foto);
      if (!eksternal?.trim()) throw new Error("Tanpa konfirmasi");
    }
    hasil = "sukses";
  } catch (e) {
    if (e instanceof Error && /belum disambungkan|belum diisi|menolak .*HTTP 4(?!08)\d\d$/.test(e.message)) {
      hasil = "ditolak";
    }
  }
  // Ulangi hanya pencatatan jika respons DB hilang, jangan ulangi panggilan kanal.
  const params = {
    p_toko: j.toko, p_id: j.id, p_sewa: j.sewa, p_hasil: hasil, p_isi: isi,
    p_foto: foto ?? null, p_eksternal: eksternal, p_waktu: eksternal ? new Date().toISOString() : null,
  };
  const catat = () => rpcV2("hasil_kiriman_v2", params, "Mencatat hasil pengiriman");
  await catat().catch(catat);
}

export async function prosesKiriman(): Promise<void> {
  const hasil = await Promise.allSettled(Array.from({ length: 5 }, prosesSatu));
  if (hasil.some((h) => h.status === "rejected")) throw new Error("Periksa antrean pengiriman");
}
