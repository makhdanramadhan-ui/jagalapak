import "server-only";
import { randomBytes } from "node:crypto";
import { bacaBatasBatalMenit, normalisasiUsername, statusBisaAjukanRefund, statusBisaBatal } from "@/lib/pembeli";
import { kirimTelegram } from "@/lib/telegram";
import type { AkunPembeli, Pelanggan, Pembayaran, Pesanan, PesananItem, Refund, Toko } from "@/lib/tipe";
import { GalatApi, hasilWajib } from "./galat";
import { klienPenjual } from "./index";
import { dbServer } from "./klien";
import { pelangganDari, simpanPesanMasuk } from "./publik";
import { aktorPelanggan, rpcV2 } from "./v2";

export type PenggunaGoogle = { id: string; email: string; nama: string };

export async function penggunaGoogleAktif(): Promise<PenggunaGoogle | null> {
  const klien = await klienPenjual();
  const { data } = await klien.auth.getUser();
  const user = data.user;
  if (!user?.id) return null;
  const meta = (user.user_metadata ?? {}) as { full_name?: string; name?: string };
  return {
    id: user.id,
    email: user.email ?? "",
    nama: (meta.full_name || meta.name || user.email?.split("@")[0] || "").trim(),
  };
}

export async function akunPembeliSaya(): Promise<{ pengguna: PenggunaGoogle | null; akun: AkunPembeli | null }> {
  const pengguna = await penggunaGoogleAktif();
  if (!pengguna) return { pengguna: null, akun: null };
  const { data, error } = await dbServer()
    .from("akun_pembeli")
    .select("*")
    .eq("user_id", pengguna.id)
    .maybeSingle<AkunPembeli>();
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return { pengguna, akun: null };
    throw new Error(`Membaca akun pembeli: ${error.message}`);
  }
  return { pengguna, akun: data ?? null };
}

export async function wajibAkunPembeli(): Promise<AkunPembeli> {
  const { pengguna, akun } = await akunPembeliSaya();
  if (!pengguna) throw new GalatApi("belum_login", "Masuk dulu dengan Google untuk melanjutkan.");
  if (!akun) throw new GalatApi("masukan_tidak_valid", "Buat username unik dulu sebelum memesan.");
  return akun;
}

export async function simpanAkunPembeli(usernameMentah: string): Promise<AkunPembeli> {
  const pengguna = await penggunaGoogleAktif();
  if (!pengguna) throw new GalatApi("belum_login", "Masuk dulu dengan Google.");
  const username = normalisasiUsername(usernameMentah);
  if (!username) {
    throw new GalatApi(
      "masukan_tidak_valid",
      "Username harus 3–24 karakter: huruf kecil, angka, atau garis bawah (_).",
    );
  }
  const { data, error } = await dbServer()
    .from("akun_pembeli")
    .upsert(
      { user_id: pengguna.id, email: pengguna.email, nama: pengguna.nama, username },
      { onConflict: "user_id" },
    )
    .select("*")
    .single<AkunPembeli>();
  if (error) {
    if (error.code === "23505") {
      throw new GalatApi("status_tidak_sesuai", "Username sudah dipakai orang lain. Pilih username lain ya.");
    }
    throw new Error(`Menyimpan akun pembeli: ${error.message}`);
  }
  return data;
}

export async function akunDariTelegram(chatId: string): Promise<AkunPembeli | null> {
  const { data, error } = await dbServer()
    .from("akun_pembeli")
    .select("*")
    .eq("telegram_chat_id", chatId)
    .maybeSingle<AkunPembeli>();
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return null;
    throw new Error(`Membaca akun Telegram: ${error.message}`);
  }
  return data ?? null;
}

export async function buatTautanTelegram(chatId: string, tokoId: string, namaTelegram: string): Promise<string> {
  const kode = randomBytes(12).toString("hex");
  const kedaluwarsa = new Date(Date.now() + 15 * 60_000).toISOString();
  const { error } = await dbServer().from("tautan_telegram").insert({
    kode,
    chat_id: chatId,
    toko_id: tokoId,
    nama_telegram: namaTelegram,
    kedaluwarsa_pada: kedaluwarsa,
  });
  if (error) throw new Error(`Membuat tautan Telegram: ${error.message}`);
  return kode;
}

export async function selesaikanTautanTelegram(kode: string): Promise<{ username: string; tokoSlug: string | null }> {
  const akun = await wajibAkunPembeli();
  const db = dbServer();
  const { data: tautan, error } = await db
    .from("tautan_telegram")
    .select("kode, chat_id, toko_id, nama_telegram, kedaluwarsa_pada, dipakai_pada")
    .eq("kode", kode)
    .maybeSingle<{
      kode: string;
      chat_id: string;
      toko_id: string;
      nama_telegram: string;
      kedaluwarsa_pada: string;
      dipakai_pada: string | null;
    }>();
  if (error) throw new Error(`Membaca tautan Telegram: ${error.message}`);
  if (!tautan) throw new GalatApi("tidak_ditemukan", "Link verifikasi Telegram tidak valid.");
  if (tautan.dipakai_pada || Date.parse(tautan.kedaluwarsa_pada) < Date.now()) {
    throw new GalatApi("status_tidak_sesuai", "Link verifikasi Telegram sudah kedaluwarsa. Kirim pesan lagi di Telegram.");
  }

  const { error: galatIkat } = await db
    .from("akun_pembeli")
    .update({ telegram_chat_id: tautan.chat_id })
    .eq("user_id", akun.user_id);
  if (galatIkat) {
    if (galatIkat.code === "23505") {
      throw new GalatApi("status_tidak_sesuai", "Akun Telegram ini sudah terhubung ke akun pembeli lain.");
    }
    throw new Error(`Menghubungkan Telegram: ${galatIkat.message}`);
  }

  await db
    .from("tautan_telegram")
    .update({ dipakai_pada: new Date().toISOString() })
    .eq("kode", kode);

  const pelanggan = await pelangganDari(tautan.toko_id, "telegram", tautan.chat_id, `@${akun.username}`);
  await db
    .from("pelanggan")
    .update({ user_id: akun.user_id, nama: `@${akun.username}` })
    .eq("id", pelanggan.id);

  const { data: toko } = await db
    .from("toko")
    .select("nama, slug")
    .eq("id", tautan.toko_id)
    .maybeSingle<{ nama: string | null; slug: string | null }>();

  await kirimTelegram(
    tautan.chat_id,
    `Akun Telegram Kakak sudah terhubung ke @${akun.username}! Sekarang Kakak bisa langsung pesan kue di ${toko?.nama ?? "toko ini"} lewat chat ini.`,
  ).catch(() => {});

  return { username: akun.username, tokoSlug: toko?.slug ?? null };
}

export async function pelangganWebPembeli(tokoId: string, akun: AkunPembeli): Promise<Pelanggan> {
  const namaTampil = akun.nama ? `${akun.nama} (@${akun.username})` : `@${akun.username}`;
  const pelanggan = await pelangganDari(tokoId, "web", akun.user_id, namaTampil);
  if (pelanggan.user_id !== akun.user_id) {
    await dbServer()
      .from("pelanggan")
      .update({ user_id: akun.user_id, nama: namaTampil })
      .eq("id", pelanggan.id);
  }
  return { ...pelanggan, user_id: akun.user_id, nama: namaTampil };
}

export type PesananPembeli = Pesanan & {
  item: PesananItem[];
  pembayaran: Pembayaran | null;
  refund: Refund[];
  bisa_batal: boolean;
  alasan_tidak_bisa_batal?: string;
  sisa_menit_batal?: number;
  bisa_refund: boolean;
};

export async function daftarPesananPembeli(toko: Toko, userId: string): Promise<{
  batas_batal_menit: number | null;
  pesanan: PesananPembeli[];
}> {
  const db = dbServer();
  const [{ data: pel }, { data: pengetahuan }] = await Promise.all([
    db
      .from("pelanggan")
      .select("id")
      .eq("toko_id", toko.id)
      .or(`user_id.eq.${userId},and(kanal.eq.web,id_kanal.eq.${userId})`)
      .returns<{ id: string }[]>(),
    db
      .from("pengetahuan")
      .select("topik, isi")
      .eq("toko_id", toko.id)
      .returns<{ topik: string; isi: string }[]>(),
  ]);
  const batas = bacaBatasBatalMenit(toko, pengetahuan ?? []);
  const ids = (pel ?? []).map((p) => p.id);
  if (ids.length === 0) return { batas_batal_menit: batas, pesanan: [] };

  const baris = hasilWajib(
    await db
      .from("pesanan")
      .select("*, item:pesanan_item(*), pembayaran:pembayaran(*), refund:refund(*)")
      .eq("toko_id", toko.id)
      .in("pelanggan_id", ids)
      .neq("status", "draf")
      .order("dibuat_pada", { ascending: false })
      .limit(50)
      .returns<(Pesanan & { item: PesananItem[]; pembayaran: Pembayaran[] | Pembayaran | null; refund: Refund[] })[]>(),
    "Membaca pesanan pembeli",
  );

  const sekarang = new Date();
  const pesanan: PesananPembeli[] = baris.map((p) => {
    const pembayaran = Array.isArray(p.pembayaran) ? (p.pembayaran[0] ?? null) : (p.pembayaran ?? null);
    const refund = Array.isArray(p.refund) ? p.refund : [];
    const batal = statusBisaBatal(p, batas, sekarang);
    return {
      ...p,
      pembayaran,
      refund,
      bisa_batal: batal.boleh,
      alasan_tidak_bisa_batal: batal.alasan,
      sisa_menit_batal: batal.sisaMenit,
      bisa_refund: statusBisaAjukanRefund({ status: p.status, pembayaran }),
    };
  });

  return { batas_batal_menit: batas, pesanan };
}

export async function batalkanPesananPembeli(
  toko: Toko,
  akun: AkunPembeli,
  pesananId: string,
  alasan: string,
): Promise<{ dibatalkan: true }> {
  const { pesanan } = await daftarPesananPembeli(toko, akun.user_id);
  const target = pesanan.find((p) => p.id === pesananId);
  if (!target) throw new GalatApi("tidak_ditemukan", "Pesanan tidak ditemukan.");
  if (!target.bisa_batal) {
    throw new GalatApi(
      "status_tidak_sesuai",
      target.alasan_tidak_bisa_batal ?? "Pesanan tidak bisa dibatalkan lagi.",
    );
  }
  await rpcV2(
    "batalkan_v2",
    {
      p_toko_id: toko.id,
      p_pesanan_id: target.id,
      p_versi: target.versi,
      p_alasan: alasan.trim() || "Dibatalkan oleh pembeli",
      p_aktor: aktorPelanggan(target.pelanggan_id),
      p_kunci: `batal-pembeli:${target.id}:${target.versi}`,
    },
    "Membatalkan pesanan",
  );
  return { dibatalkan: true };
}

export async function ajukanRefundPembeli(
  toko: Toko,
  akun: AkunPembeli,
  pesananId: string,
  alasan: string,
): Promise<{ diajukan: true }> {
  const { pesanan } = await daftarPesananPembeli(toko, akun.user_id);
  const target = pesanan.find((p) => p.id === pesananId);
  if (!target) throw new GalatApi("tidak_ditemukan", "Pesanan tidak ditemukan.");
  if (!target.bisa_refund) {
    throw new GalatApi("status_tidak_sesuai", "Refund hanya bisa diajukan untuk pesanan yang sudah dibayar.");
  }
  const db = dbServer();
  const teks = `[Permintaan refund ${target.kode} oleh @${akun.username}] Alasan: ${alasan.trim()}`;
  await simpanPesanMasuk(target.pelanggan_id, teks, {
    id: `refund-req:${target.id}:${Date.now()}`,
    waktu: new Date().toISOString(),
    akun: `web:${akun.username}`,
  });
  await db
    .from("pelanggan")
    .update({ perlu_dibalas: true, mode_percakapan: "menunggu_penjual" })
    .eq("id", target.pelanggan_id);
  return { diajukan: true };
}
