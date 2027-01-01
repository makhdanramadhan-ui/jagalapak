import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { User } from "@supabase/supabase-js";
import type { Toko } from "@/lib/tipe";
import { GalatApi } from "./galat";
import { dbServer } from "./klien";

export const NAMA_COOKIE_VERIF_HAPUS = "kuelola_verif_hapus";
export const MASA_VERIF_DETIK = 300; // 5 menit

const STATUS_PESANAN_AKTIF = ["menunggu", "disetujui", "diproses", "siap_diambil", "siap_dikirim"] as const;
const BUCKET_FOTO = "foto";

function kunciTanda(): string {
  const kunci = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!kunci) throw new Error("Kunci tanda tangan verifikasi belum tersedia");
  return kunci;
}

function tanda(muatan: string): string {
  return createHmac("sha256", kunciTanda()).update(`verif-hapus:${muatan}`).digest("base64url");
}

export function buatTokenVerifHapus(userId: string, sekarangMs = Date.now()): string {
  const habisPada = Math.floor(sekarangMs / 1000) + MASA_VERIF_DETIK;
  const muatan = `${userId}.${habisPada}`;
  return `${muatan}.${tanda(muatan)}`;
}

export function cekTokenVerifHapus(token: string | undefined, userId: string, sekarangMs = Date.now()): boolean {
  if (!token) return false;
  const bagian = token.split(".");
  if (bagian.length !== 3) return false;
  const [id, habisStr, sig] = bagian;
  if (!id || id !== userId) return false;
  const habis = Number(habisStr);
  if (!Number.isFinite(habis) || habis < Math.floor(sekarangMs / 1000)) return false;

  const diharapkan = tanda(`${id}.${habisStr}`);
  const a = Buffer.from(sig);
  const b = Buffer.from(diharapkan);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function penggunaPakaiGoogle(user: Pick<User, "app_metadata" | "identities">): boolean {
  if (user.app_metadata?.provider === "google") return true;
  return (user.identities ?? []).some((identitas) => identitas.provider === "google");
}

export async function cekSyaratHapusToko(tokoId: string): Promise<{ pesanan_aktif: number; refund_tertunda: number }> {
  const db = dbServer();
  const [pesanan, refund] = await Promise.all([
    db
      .from("pesanan")
      .select("id", { count: "exact", head: true })
      .eq("toko_id", tokoId)
      .in("status", [...STATUS_PESANAN_AKTIF]),
    db.from("refund").select("id", { count: "exact", head: true }).eq("toko_id", tokoId).eq("status", "menunggu_bukti"),
  ]);
  if (pesanan.error) throw new Error(`Memeriksa pesanan aktif: ${pesanan.error.message}`);
  if (refund.error) throw new GalatApi("layanan_tidak_tersedia");
  const refundTertunda = refund.count ?? 0;
  return {
    pesanan_aktif: pesanan.count ?? 0,
    refund_tertunda: refundTertunda,
  };
}

async function hapusStorageToko(tokoId: string) {
  const penyimpanan = dbServer().storage.from(BUCKET_FOTO);
  const kumpul = async (awal: string): Promise<string[]> => {
    const { data, error } = await penyimpanan.list(awal, { limit: 100 });
    if (error || !data?.length) return [];
    const hasil: string[] = [];
    for (const item of data) {
      const jalur = `${awal}/${item.name}`;
      if (item.id === null) {
        hasil.push(...(await kumpul(jalur)));
      } else {
        hasil.push(jalur);
      }
    }
    return hasil;
  };
  try {
    const daftar = await kumpul(tokoId);
    if (daftar.length > 0) await penyimpanan.remove(daftar);
  } catch {
    // Pembersihan file tidak memblokir penghapusan akun
  }
}

export async function hapusTokoPermanen(toko: Toko): Promise<{ terhapus: true }> {
  const syarat = await cekSyaratHapusToko(toko.id);
  if (syarat.pesanan_aktif > 0 || syarat.refund_tertunda > 0) {
    throw new GalatApi(
      "status_tidak_sesuai",
      "Masih ada pesanan aktif atau pengembalian dana yang belum selesai. Selesaikan dulu sebelum menghapus toko.",
    );
  }

  const db = dbServer();
  const rpc = await db.rpc("hapus_toko_permanen", { p_toko_id: toko.id });
  if (rpc.error) {
    if (rpc.error.message.includes("masih_ada_pesanan_aktif")) {
      throw new GalatApi(
        "status_tidak_sesuai",
        "Masih ada pesanan aktif atau pengembalian dana yang belum selesai. Selesaikan dulu sebelum menghapus toko.",
      );
    }
    if (rpc.error.code === "PGRST202" || rpc.error.code === "42883") {
      throw new GalatApi("layanan_tidak_tersedia", "Penghapusan toko belum tersedia. Coba lagi nanti.");
    } else {
      throw new Error(`Menghapus data toko: ${rpc.error.message}`);
    }
  }

  await hapusStorageToko(toko.id);

  const hapusAkun = await db.auth.admin.deleteUser(toko.pemilik_id);
  if (hapusAkun.error) {
    throw new Error(`Menghapus akun penjual: ${hapusAkun.error.message}`);
  }

  return { terhapus: true };
}
