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
  const kunci = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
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
    db.from("refund").select("id", { count: "exact", head: true }).eq("toko_id", tokoId).eq("status", "menunggu"),
  ]);
  if (pesanan.error) throw new Error(`Memeriksa pesanan aktif: ${pesanan.error.message}`);
  // Jika tabel refund belum ada di skema lama, anggap 0
  const refundTertunda = refund.error ? 0 : (refund.count ?? 0);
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

async function hapusPublicFallback(tokoId: string) {
  const db = dbServer();
  const hapus = async (tabel: string, kolom: string, nilai: string | string[]) => {
    const q = Array.isArray(nilai)
      ? nilai.length === 0
        ? null
        : db.from(tabel).delete().in(kolom, nilai)
      : db.from(tabel).delete().eq(kolom, nilai);
    if (!q) return;
    const { error } = await q;
    if (error && error.code !== "42P01" && error.code !== "PGRST205") {
      if (error.code === "23503" || error.code === "42501") {
        throw new GalatApi(
          "layanan_tidak_tersedia",
          "Fitur hapus akun belum aktif di database. Minta admin menjalankan migrasi 20270113000000_hapus_toko.sql di Supabase.",
        );
      }
      throw new Error(`Menghapus ${tabel}: ${error.message}`);
    }
  };

  const [pesananRes, pelangganRes] = await Promise.all([
    db.from("pesanan").select("id").eq("toko_id", tokoId),
    db.from("pelanggan").select("id").eq("toko_id", tokoId),
  ]);
  const pesananIds = (pesananRes.data ?? []).map((p: { id: string }) => p.id);
  const pelangganIds = (pelangganRes.data ?? []).map((p: { id: string }) => p.id);

  await hapus("mutasi_penjualan", "toko_id", tokoId);
  await hapus("refund", "toko_id", tokoId);
  await hapus("kasus_pesanan", "toko_id", tokoId);
  await hapus("notifikasi", "toko_id", tokoId);
  await hapus("reservasi", "toko_id", tokoId);
  await hapus("pembayaran", "toko_id", tokoId);
  await hapus("revisi_pesanan", "toko_id", tokoId);
  await hapus("bukti_bayar", "toko_id", tokoId);
  await hapus("jejak_agen", "toko_id", tokoId);
  await hapus("pesanan_item", "pesanan_id", pesananIds);
  await hapus("pesanan", "toko_id", tokoId);
  await hapus("pesan", "pelanggan_id", pelangganIds);
  await hapus("pelanggan", "toko_id", tokoId);
  await hapus("produk", "toko_id", tokoId);
  await hapus("pengetahuan", "toko_id", tokoId);
  await hapus("tanggal_tutup", "toko_id", tokoId);
  await hapus("pesan_pendamping", "toko_id", tokoId);
  await hapus("langganan_notifikasi", "toko_id", tokoId);
  await hapus("toko", "id", tokoId);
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
      await hapusPublicFallback(toko.id);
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
