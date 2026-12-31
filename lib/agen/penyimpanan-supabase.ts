import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { Pelanggan, Pengetahuan, Pesan, PesanPendamping, Produk, Toko } from "@/lib/tipe";
import { GalatAlat, type KodeGalat } from "./galat";
import type { Penyimpanan, PesananBerisi } from "./penyimpanan";
import { stokTersedia, type StokDitahan } from "./stok";

const PESANAN_BERISI = "*, item:pesanan_item(*), bukti:bukti_bayar(status)";

type Jawaban<T> = { data: T | null; error: { message: string } | null };

const PENOLAKAN_DATABASE: Partial<Record<string, { code: KodeGalat; pesan: string }>> = {
  masukan_tidak_valid: { code: "masukan_tidak_valid", pesan: "Isi pesanan tidak lengkap atau tidak sah." },
  tidak_ditemukan: { code: "tidak_ditemukan", pesan: "Kue atau pesanan itu sudah tidak tersedia." },
  stok_kurang: { code: "stok_kurang", pesan: "Stok kue tidak cukup." },
  tanggal_terlalu_dekat: { code: "tanggal_terlalu_dekat", pesan: "Tanggal ambil terlalu dekat atau sudah lewat." },
  tanggal_tutup: { code: "tanggal_tutup", pesan: "Toko tutup di tanggal itu." },
  tanggal_penuh: { code: "tanggal_penuh", pesan: "Pesanan di tanggal itu sudah penuh." },
  status_tidak_sesuai: { code: "status_tidak_sesuai", pesan: "Status pesanan sudah berubah." },
};

function galatDatabase(pesan: string, apa: string): Error {
  const penolakan = PENOLAKAN_DATABASE[pesan];
  return penolakan ? new GalatAlat(penolakan.code, penolakan.pesan) : new Error(`${apa}: ${pesan}`);
}

function wajib<T>({ data, error }: Jawaban<T>, apa: string): T {
  if (error) throw galatDatabase(error.message, apa);
  if (data === null) throw new Error(`${apa}: tidak ditemukan`);
  return data;
}

export function penyimpananSupabase(): Penyimpanan {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const kunci = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !kunci) throw new Error("NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY belum diisi");
  const db = createClient(url, kunci, { auth: { persistSession: false, autoRefreshToken: false } });

  async function bacaPesanan(pesananId: string): Promise<PesananBerisi> {
    return wajib(
      await db.from("pesanan").select(PESANAN_BERISI).eq("id", pesananId).single<PesananBerisi>(),
      "Membaca pesanan",
    );
  }

  return {
    async ambilToko(tokoId) {
      return wajib(await db.from("toko").select("*").eq("id", tokoId).single<Toko>(), "Membaca toko");
    },

    async ambilPelanggan(pelangganId) {
      return wajib(
        await db.from("pelanggan").select("*").eq("id", pelangganId).single<Pelanggan>(),
        "Membaca pelanggan",
      );
    },

    async produkAktif(tokoId) {
      const [produk, ditahan] = await Promise.all([
        db.from("produk").select("*").eq("toko_id", tokoId).eq("aktif", true).order("nama").returns<Produk[]>(),
        db.rpc("stok_ditahan", { p_toko_id: tokoId }),
      ]);
      return stokTersedia(wajib(produk, "Membaca produk"), wajib<StokDitahan>(ditahan, "Membaca stok yang ditahan"));
    },

    async daftarPengetahuan(tokoId) {
      return wajib(
        await db.from("pengetahuan").select("*").eq("toko_id", tokoId).order("topik").returns<Pengetahuan[]>(),
        "Membaca pengetahuan",
      );
    },

    async jadwal(tokoId, dari, sampai) {
      const [tutup, pesanan] = await Promise.all([
        db
          .from("tanggal_tutup")
          .select("tanggal")
          .eq("toko_id", tokoId)
          .gte("tanggal", dari)
          .lte("tanggal", sampai)
          .returns<{ tanggal: string }[]>(),
        db
          .from("pesanan")
          .select("id, tanggal_ambil, pelanggan!inner(kanal), pesanan_item!inner(cara_jual)")
          .eq("toko_id", tokoId)
          .in("status", ["disetujui", "selesai"])
          .neq("pelanggan.kanal", "uji")
          .eq("pesanan_item.cara_jual", "preorder")
          .gte("tanggal_ambil", dari)
          .lte("tanggal_ambil", sampai)
          .returns<{ tanggal_ambil: string }[]>(),
      ]);
      const terisi: Record<string, number> = {};
      for (const { tanggal_ambil } of wajib(pesanan, "Membaca jadwal pesanan")) {
        terisi[tanggal_ambil] = (terisi[tanggal_ambil] ?? 0) + 1;
      }
      return { tutup: wajib(tutup, "Membaca tanggal tutup").map((t) => t.tanggal), terisi };
    },

    async riwayatPelanggan(pelangganId, batas) {
      const pesan = wajib(
        await db
          .from("pesan")
          .select("*")
          .eq("pelanggan_id", pelangganId)
          .order("dibuat_pada", { ascending: false })
          .limit(batas)
          .returns<Pesan[]>(),
        "Membaca percakapan",
      );
      return pesan.reverse();
    },

    async hitungPesanMasuk(pelangganId, sejak) {
      const { count, error } = await db
        .from("pesan")
        .select("id", { count: "exact", head: true })
        .eq("pelanggan_id", pelangganId)
        .eq("arah", "masuk")
        .gte("dibuat_pada", sejak);
      if (error || count === null) throw new Error(`Menghitung pesan: ${error?.message ?? "jumlah kosong"}`);
      return count;
    },

    async pesananPelanggan(pelangganId, batas) {
      return wajib(
        await db
          .from("pesanan")
          .select(PESANAN_BERISI)
          .eq("pelanggan_id", pelangganId)
          .order("dibuat_pada", { ascending: false })
          .limit(batas)
          .returns<PesananBerisi[]>(),
        "Membaca pesanan pelanggan",
      );
    },

    async simpanDraf({ item, ...pesanan }) {
      const lama = await db
        .from("pesanan")
        .select("id")
        .eq("pelanggan_id", pesanan.pelanggan_id)
        .eq("status", "draf")
        .maybeSingle<{ id: string }>();
      if (lama.error) throw new Error(`Membaca draf: ${lama.error.message}`);

      const tulis = lama.data
        ? db.from("pesanan").update(pesanan).eq("id", lama.data.id).eq("status", "draf")
        : db.from("pesanan").insert({ ...pesanan, status: "draf", token_nota: randomBytes(16).toString("hex") });
      const { id } = wajib(await tulis.select("id").single<{ id: string }>(), "Menyimpan draf");

      const hapus = await db.from("pesanan_item").delete().eq("pesanan_id", id);
      if (hapus.error) throw galatDatabase(hapus.error.message, "Mengganti isi draf");
      const isi = await db.from("pesanan_item").insert(item.map((i) => ({ ...i, pesanan_id: id })));
      if (isi.error) throw galatDatabase(isi.error.message, "Menyimpan isi draf");
      return bacaPesanan(id);
    },

    async ubahStatusPesanan(pesananId, dari, ke) {
      const berubah = wajib(
        await db
          .from("pesanan")
          .update({ status: ke })
          .eq("id", pesananId)
          .in("status", dari)
          .select("id")
          .returns<{ id: string }[]>(),
        "Mengubah status pesanan",
      );
      return berubah.length > 0;
    },

    async tandaiPerluDibalas(pelangganId) {
      const { error } = await db.from("pelanggan").update({ perlu_dibalas: true }).eq("id", pelangganId);
      if (error) throw new Error(`Meneruskan ke penjual: ${error.message}`);
    },

    async riwayatPendamping(tokoId, batas) {
      const pesan = wajib(
        await db
          .from("pesan_pendamping")
          .select("*")
          .eq("toko_id", tokoId)
          .order("dibuat_pada", { ascending: false })
          .limit(batas)
          .returns<PesanPendamping[]>(),
        "Membaca percakapan pendamping",
      );
      return pesan.reverse();
    },

    async simpanPesanPendamping(pesan) {
      const { error } = await db.from("pesan_pendamping").insert(pesan);
      if (error) throw new Error(`Menyimpan percakapan pendamping: ${error.message}`);
    },

    async pakaiKuota(kunci, batas, jendelaDetik) {
      return wajib<boolean>(
        await db.rpc("pakai_kuota", { p_kunci: kunci, p_batas: batas, p_jendela_detik: jendelaDetik }),
        "Memeriksa batas pesan",
      );
    },

    async adaPesananUji(tokoId) {
      const pesanan = wajib(
        await db
          .from("pesanan")
          .select("id, pelanggan!inner(kanal)")
          .eq("toko_id", tokoId)
          .eq("pelanggan.kanal", "uji")
          .in("status", ["menunggu", "disetujui", "ditolak", "selesai"])
          .limit(1)
          .returns<{ id: string }[]>(),
        "Membaca pesanan percobaan",
      );
      return pesanan.length > 0;
    },

    async slugTerpakai(slug, tokoId) {
      const toko = wajib(
        await db.from("toko").select("id").eq("slug", slug).neq("id", tokoId).returns<{ id: string }[]>(),
        "Memeriksa alamat toko",
      );
      return toko.length > 0;
    },

    async ubahToko(tokoId, perubahan) {
      return wajib(
        await db.from("toko").update(perubahan).eq("id", tokoId).select("*").single<Toko>(),
        "Mengubah toko",
      );
    },

    async simpanProduk(tokoId, produkId, isi) {
      const tulis = produkId
        ? db.from("produk").update(isi).eq("id", produkId).eq("toko_id", tokoId)
        : db.from("produk").insert({ ...isi, toko_id: tokoId, aktif: true });
      return wajib(await tulis.select("*").single<Produk>(), "Menyimpan produk");
    },

    async nonaktifkanProduk(tokoId, produkId) {
      const { error } = await db.from("produk").update({ aktif: false }).eq("id", produkId).eq("toko_id", tokoId);
      if (error) throw new Error(`Menghapus produk: ${error.message}`);
    },

    async simpanPengetahuan(tokoId, topik, isi) {
      return wajib(
        await db
          .from("pengetahuan")
          .upsert({ toko_id: tokoId, topik, isi }, { onConflict: "toko_id,topik" })
          .select("*")
          .single<Pengetahuan>(),
        "Menyimpan aturan toko",
      );
    },

    async catatJejak(jejak) {
      const { error } = await db.from("jejak_agen").insert(jejak);
      if (error) console.error(`Jejak agen gagal dicatat: ${error.message}`);
    },
  };
}
