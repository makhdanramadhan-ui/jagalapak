import "server-only";
import type { Katalog, Pelanggan, Pesan, PesananItem, Pesanan, ProdukPublik, Refund, StatusPesanan, Toko } from "@/lib/tipe";
import { jadwalDariTeks } from "@/lib/agen/jadwal";
import { stokTersedia, type StokDitahan } from "@/lib/agen/stok";
import { ambilTokoSaya } from ".";
import { GalatApi, hasilWajib } from "./galat";
import { dbServer } from "./klien";
import { rpcV2 } from "./v2";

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
    dbServer()
      .from("produk")
      .select("id,nama,deskripsi,harga,satuan,cara_jual,stok,detail_wajib,foto_url,urutan")
      .eq("toko_id", toko.id)
      .eq("aktif", true)
      .order("urutan")
      .order("nama"),
    dbServer().rpc("stok_ditahan", { p_toko_id: toko.id }),
  ]);
  const produk = stokTersedia(
    hasilWajib<ProdukPublik[]>(semua, "Membaca kue"),
    hasilWajib<StokDitahan>(ditahan, "Membaca stok yang ditahan"),
  );
  const { nama, slug, deskripsi, alamat, jam_buka, warna, nomor_whatsapp, logo_url } = toko;
  const { foto_sampul, gaya, minimal_hari_pesan, ongkir } = toko;
  const { buka_pukul, tutup_pukul, hari_buka } = toko.buka_pukul ? toko : jadwalDariTeks(jam_buka);
  return {
    toko: {
      nama, slug, deskripsi, alamat, jam_buka, warna, nomor_whatsapp, logo_url,
      foto_sampul, gaya, buka_pukul, tutup_pukul, hari_buka, minimal_hari_pesan, ongkir,
      wilayah_antar: ongkir === null ? "" : toko.wilayah_antar,
      cara_terima: ongkir === null ? ["ambil"] : ["ambil", "antar"],
    },
    produk,
  };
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

export type SumberPesan = { id: string; waktu: string };
export async function simpanPesanMasuk(
  pelangganId: string, isi: string, sumber?: { id: string; waktu?: string; akun: string }, fotoMasuk = false,
): Promise<SumberPesan | null> {
  const db = dbServer();
  const pelanggan = hasilWajib(await db.from("pelanggan").select("toko_id").eq("id", pelangganId)
    .single<{ toko_id: string }>(), "Membaca toko pelanggan");
  // Versi sebelumnya memakai wa_message_id untuk kedua kanal. Jangan balas ulang saat polling pertama.
  if (sumber) {
    const lama = await db.from("pesan").select("id")
      .match({ toko_id: pelanggan.toko_id, pelanggan_id: pelangganId, arah: "masuk", wa_message_id: sumber.id })
      .maybeSingle();
    if (lama.error) throw new Error("Pemeriksaan pesan lama gagal");
    if (lama.data) return null;
  }
  const { data, error } = await db.from("pesan").insert({
    toko_id: pelanggan.toko_id, pelanggan_id: pelangganId, arah: "masuk", isi,
    id_pesan_kanal: sumber?.id, waktu_kanal: sumber?.waktu, akun_kanal: sumber?.akun,
    status_kirim: "diterima", foto_masuk: fotoMasuk,
  }).select("id,waktu_kanal,diterima_pada").single<{ id: string; waktu_kanal: string | null; diterima_pada: string }>();
  if (error?.code === GANDA) return null;
  if (error) throw new Error(`Menyimpan pesan: ${error.message}`);
  return { id: data.id, waktu: data.waktu_kanal ?? data.diterima_pada };
}

export async function simpanPesanWeb(
  tokoId: string,
  pelangganId: string,
  isi: string,
  opsi: { kunci: string; sidik: string; akun: string; fotoMasuk?: boolean; waktu?: string },
): Promise<SumberPesan | null> {
  const hasil = await rpcV2<{ baru: boolean; id: string; waktu: string }>(
    "simpan_pesan_web_v3",
    {
      p_toko_id: tokoId,
      p_pelanggan_id: pelangganId,
      p_isi: isi,
      p_kunci: opsi.kunci,
      p_sidik: opsi.sidik,
      p_akun: opsi.akun,
      p_foto_masuk: opsi.fotoMasuk ?? false,
      p_waktu: opsi.waktu ?? null,
    },
    "Menyimpan pesan",
  );
  return hasil.baru ? { id: hasil.id, waktu: hasil.waktu } : null;
}

export type LacakPesanan = {
  kode: string;
  status: StatusPesanan;
  tanggal_ambil: string;
  jam_ambil: string | null;
  cara_terima: "ambil" | "antar";
  ongkir: number;
  total: number;
  toko: Pick<Toko, "nama" | "slug" | "alamat" | "jam_buka" | "warna">;
  item: Pick<PesananItem, "nama_produk" | "harga_satuan" | "jumlah" | "detail">[];
  token_nota: string | null;
};

export async function bacaLacak(token: string): Promise<LacakPesanan | null> {
  if (!token || token.length < 32) return null;
  const { data, error } = await dbServer().rpc("lacak_pesanan_v2", { p_token: token });
  if (error) throw new Error(`Membaca pelacakan: ${error.message}`);
  return (data as LacakPesanan | null) ?? null;
}

export type Nota = Pesanan & {
  item: PesananItem[];
  toko: Pick<Toko, "nama" | "slug" | "alamat" | "jam_buka" | "warna">;
  refund?: Pick<Refund, "id" | "nominal" | "alasan" | "status" | "transfer_pada">[];
};

export async function bacaNota(token: string): Promise<Nota | null> {
  if (!hasilWajib<boolean>(await dbServer().rpc("nota_sah_v2", { p_token: token }), "Memeriksa nota")) return null;
  const db = dbServer();
  const { data, error } = await db
    .from("pesanan")
    .select("*, item:pesanan_item!pesanan_item_pesanan_id_fkey(*), toko!inner(nama, slug, alamat, jam_buka, warna)")
    .eq("token_nota", token)
    .eq("status", "selesai")
    .maybeSingle<Nota>();
  if (error) throw new Error(`Membaca nota: ${error.message}`);
  if (!data) return null;
  const refund = await db
    .from("refund")
    .select("id, nominal, alasan, status, transfer_pada")
    .eq("toko_id", data.toko_id)
    .eq("pesanan_id", data.id)
    .order("dibuat_pada");
  return {
    ...data,
    refund: refund.error ? [] : (refund.data as Pick<Refund, "id" | "nominal" | "alasan" | "status" | "transfer_pada">[]),
  };
}
