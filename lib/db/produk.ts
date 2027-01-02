import "server-only";
import { z } from "zod";
import { stokPenjual, type StokDitahan } from "@/lib/agen/stok";
import { skemaSatuan } from "@/lib/satuan";
import type { Produk } from "@/lib/tipe";
import { GalatApi, hasilWajib } from "./galat";
import { periksaMenu } from "./menu";
import { bacaGambarMasuk, simpanFotoPublik } from "./gambar";
import { dbServer } from "./klien";

const kolom = {
  nama: z.string().trim().min(1).max(80),
  deskripsi: z.string().trim().max(500),
  harga: z.number().int().min(1).max(100_000_000),
  satuan: skemaSatuan,
  cara_jual: z.enum(["siap", "preorder"]),
  stok: z.number().int().min(0).max(100_000),
  detail_wajib: z.array(z.string().trim().min(1).max(40)).max(6),
  aktif: z.boolean(),
  urutan: z.number().int().min(0).max(2147483647),
};

export const skemaProdukBaru = z.object({
  ...kolom,
  deskripsi: kolom.deskripsi.default(""),
  satuan: kolom.satuan.default(""),
  stok: kolom.stok.default(0),
  detail_wajib: kolom.detail_wajib.default([]),
  aktif: kolom.aktif.default(true),
  urutan: kolom.urutan.optional(),
});
export const skemaProduk = z
  .object(kolom)
  .partial()
  .refine((isi) => Object.keys(isi).length > 0);

async function bacaReservasi(tokoId: string): Promise<StokDitahan> {
  return hasilWajib<StokDitahan>(
    await dbServer().rpc("stok_ditahan", { p_toko_id: tokoId }),
    "Membaca stok yang ditahan",
  );
}

export async function daftarProduk(tokoId: string): Promise<Produk[]> {
  const [produk, ditahan] = await Promise.all([
    dbServer()
      .from("produk")
      .select("*")
      .eq("toko_id", tokoId)
      .order("aktif", { ascending: false })
      .order("urutan")
      .order("nama")
      .returns<Produk[]>(),
    bacaReservasi(tokoId),
  ]);
  return stokPenjual(hasilWajib(produk, "Membaca kue"), ditahan);
}

export async function buatProduk(tokoId: string, isi: z.output<typeof skemaProdukBaru>): Promise<Produk> {
  await periksaMenu(tokoId, isi);
  const produk = hasilWajib(
    await dbServer().from("produk").insert({ ...isi, toko_id: tokoId }).select("*").single<Produk>(),
    "Menambah kue",
  );
  return stokPenjual([produk], [])[0];
}

export async function ubahProduk(
  tokoId: string,
  id: string,
  isi: z.output<typeof skemaProduk> | { foto_url: string },
): Promise<Produk> {
  const db = dbServer();
  type Menu = Pick<Produk, "nama" | "deskripsi">;
  let lama: Menu | undefined;
  if (!("foto_url" in isi) && (isi.nama !== undefined || isi.deskripsi !== undefined || isi.aktif)) {
    lama = hasilWajib(
      await db.from("produk").select("nama,deskripsi").eq("toko_id", tokoId).eq("id", id).maybeSingle<Menu>(),
      "Membaca kue",
    );
    const nama = isi.nama ?? lama.nama;
    const deskripsi = isi.deskripsi ?? lama.deskripsi;
    if (isi.aktif || nama !== lama.nama || deskripsi !== lama.deskripsi) {
      await periksaMenu(tokoId, { nama, deskripsi });
    }
  }
  const ditahan = await bacaReservasi(tokoId);
  const tulis = db.from("produk").update(isi).eq("toko_id", tokoId).eq("id", id);
  if (lama) tulis.match(lama);
  const hasil = await tulis.select("*").maybeSingle<Produk>();
  if (lama && !hasil.error && !hasil.data) throw new GalatApi("versi_berubah", "Menu berubah. Muat ulang lalu coba lagi.");
  return stokPenjual([hasilWajib(hasil, "Mengubah kue")], ditahan)[0];
}

export async function simpanFoto(tokoId: string, produkId: string, foto: unknown): Promise<Produk> {
  const gambar = await bacaGambarMasuk(foto);
  hasilWajib(
    await dbServer().from("produk").select("id").eq("toko_id", tokoId).eq("id", produkId).maybeSingle<{ id: string }>(),
    "Membaca kue",
  );
  return ubahProduk(tokoId, produkId, { foto_url: await simpanFotoPublik(`${tokoId}/${produkId}`, gambar) });
}

const PESAN_ADA_TRANSAKSI =
  "Kue ini sudah pernah masuk ke riwayat pesanan, jadi tidak bisa dihapus agar catatan penjualan dan nota tetap aman.";

export async function hapusProduk(tokoId: string, id: string): Promise<{ terhapus: true; id: string }> {
  const db = dbServer();
  const rpc = await db.rpc("hapus_produk_permanen", { p_toko_id: tokoId, p_produk_id: id });
  if (!rpc.error) {
    return { terhapus: true, id };
  }
  if (rpc.error.message.includes("tidak_ditemukan")) throw new GalatApi("tidak_ditemukan");
  if (rpc.error.message.includes("status_tidak_sesuai") || rpc.error.code === "23503") {
    throw new GalatApi("status_tidak_sesuai", PESAN_ADA_TRANSAKSI);
  }
  if (rpc.error.code !== "PGRST202" && rpc.error.code !== "42883") {
    throw new Error(`Menghapus kue: ${rpc.error.message}`);
  }

  hasilWajib(
    await db.from("produk").select("id").eq("toko_id", tokoId).eq("id", id).maybeSingle<{ id: string }>(),
    "Membaca kue",
  );

  const [dipakaiPesanan, dipakaiReservasi] = await Promise.all([
    db.from("pesanan_item").select("id").eq("produk_id", id).limit(1),
    db.from("reservasi").select("id").eq("toko_id", tokoId).eq("produk_id", id).limit(1),
  ]);
  if (dipakaiPesanan.error) throw new Error(`Memeriksa pesanan kue: ${dipakaiPesanan.error.message}`);
  if (dipakaiReservasi.error) throw new Error(`Memeriksa reservasi kue: ${dipakaiReservasi.error.message}`);
  if ((dipakaiPesanan.data?.length ?? 0) > 0 || (dipakaiReservasi.data?.length ?? 0) > 0) {
    throw new GalatApi("status_tidak_sesuai", PESAN_ADA_TRANSAKSI);
  }

  const hapus = await db
    .from("produk")
    .delete()
    .eq("toko_id", tokoId)
    .eq("id", id)
    .select("id")
    .maybeSingle<{ id: string }>();
  if (hapus.error) {
    if (hapus.error.code === "23503") throw new GalatApi("status_tidak_sesuai", PESAN_ADA_TRANSAKSI);
    if (hapus.error.code === "42501") {
      throw new GalatApi(
        "layanan_tidak_tersedia",
        "Fitur hapus kue belum aktif di database. Minta admin menjalankan migrasi 20270113000000_hapus_toko.sql di Supabase.",
      );
    }
    throw new Error(`Menghapus kue: ${hapus.error.message}`);
  }
  if (!hapus.data) throw new GalatApi("tidak_ditemukan");
  return { terhapus: true, id: hapus.data.id };
}
