import "server-only";
import type { Katalog, Pelanggan, Pesan, PesananItem, Pesanan, Produk, Toko } from "@/lib/tipe";
import { stokTersedia, type StokDitahan } from "@/lib/agen/stok";
import { ambilTokoSaya } from ".";
import { GalatApi, hasilWajib } from "./galat";
import { dbServer } from "./klien";

const BATAS_PESAN = 100;

async function pemilikYangLogin(): Promise<string | null> {
  try {
    return (await ambilTokoSaya()).pemilik_id;
  } catch (galat) {
    if (galat instanceof GalatApi && galat.code === "belum_login") return null;
    throw galat;
  }
}

export async function tokoUntukPengunjung(slug: string): Promise<{ toko: Toko; milikSendiri: boolean }> {
  const [toko, pemilik] = await Promise.all([
    dbServer().from("toko").select("*").eq("slug", slug).maybeSingle<Toko>(),
    pemilikYangLogin(),
  ]);
  const ketemu = hasilWajib(toko, "Membaca toko");
  const milikSendiri = ketemu.pemilik_id === pemilik;
  if (ketemu.status !== "aktif" && !milikSendiri) throw new GalatApi("tidak_ditemukan");
  return { toko: ketemu, milikSendiri };
}

export async function katalog(toko: Toko): Promise<Katalog> {
  const [semua, ditahan] = await Promise.all([
    dbServer().from("produk").select("*").eq("toko_id", toko.id).eq("aktif", true).order("nama"),
    dbServer().rpc("stok_ditahan", { p_toko_id: toko.id }),
  ]);
  const produk = stokTersedia(
    hasilWajib<Produk[]>(semua, "Membaca kue"),
    hasilWajib<StokDitahan>(ditahan, "Membaca stok yang ditahan"),
  );
  const { nama, slug, deskripsi, alamat, jam_buka, warna, nomor_whatsapp } = toko;
  return { toko: { nama, slug, deskripsi, alamat, jam_buka, warna, nomor_whatsapp }, produk };
}

export async function pelangganDari(
  tokoId: string,
  kanal: Pelanggan["kanal"],
  idKanal: string,
  nama?: string,
): Promise<Pelanggan> {
  const db = dbServer();
  const cari = () =>
    db.from("pelanggan").select("*").match({ toko_id: tokoId, kanal, id_kanal: idKanal }).maybeSingle<Pelanggan>();
  const lama = await cari();
  if (lama.error) throw new Error(`Membaca pelanggan: ${lama.error.message}`);
  if (lama.data) return lama.data;
  const baru = await db
    .from("pelanggan")
    .upsert(
      { toko_id: tokoId, kanal, id_kanal: idKanal, nama: nama ?? null },
      { onConflict: "toko_id,kanal,id_kanal", ignoreDuplicates: true },
    )
    .select("*")
    .maybeSingle<Pelanggan>();
  if (baru.error) throw new Error(`Mencatat pelanggan: ${baru.error.message}`);
  return baru.data ?? hasilWajib(await cari(), "Membaca pelanggan");
}

export async function percakapanSesi(tokoId: string, kanal: Pelanggan["kanal"], idKanal: string): Promise<Pesan[]> {
  const db = dbServer();
  const pelanggan = await db
    .from("pelanggan")
    .select("id")
    .match({ toko_id: tokoId, kanal, id_kanal: idKanal })
    .maybeSingle<{ id: string }>();
  if (pelanggan.error) throw new Error(`Membaca pelanggan: ${pelanggan.error.message}`);
  if (!pelanggan.data) return [];
  const pesan: Pesan[] = hasilWajib(
    await db
      .from("pesan")
      .select("*")
      .eq("pelanggan_id", pelanggan.data.id)
      .order("dibuat_pada", { ascending: false })
      .limit(BATAS_PESAN),
    "Membaca percakapan",
  );
  return pesan.reverse();
}

const GANDA = "23505";

export async function simpanPesanMasuk(pelangganId: string, isi: string, waMessageId?: string): Promise<boolean> {
  const { error } = await dbServer()
    .from("pesan")
    .insert({
      pelanggan_id: pelangganId,
      arah: "masuk",
      isi,
      wa_message_id: waMessageId ?? null,
      status_kirim: "diterima",
    });
  if (error?.code === GANDA) return false;
  if (error) throw new Error(`Menyimpan pesan: ${error.message}`);
  return true;
}

export type Nota = Pesanan & { item: PesananItem[]; toko: Pick<Toko, "nama" | "slug" | "alamat" | "jam_buka" | "warna"> };

export async function bacaNota(token: string): Promise<Nota | null> {
  const { data, error } = await dbServer()
    .from("pesanan")
    .select("*, item:pesanan_item!pesanan_item_pesanan_id_fkey(*), toko!inner(nama, slug, alamat, jam_buka, warna)")
    .eq("token_nota", token)
    .in("status", ["disetujui", "selesai"])
    .maybeSingle<Nota>();
  if (error) throw new Error(`Membaca nota: ${error.message}`);
  return data;
}
