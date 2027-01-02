import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { untukAgen } from "@/lib/db/galat";
import { buatProduk, ubahProduk } from "@/lib/db/produk";
import type { Pelanggan, Pembayaran, Pengetahuan, Pesan, PesanPendamping, Produk, Toko } from "@/lib/tipe";
import { GalatAlat, type KodeGalat } from "./galat";
import type { Penyimpanan, PesananBerisi } from "./penyimpanan";
import { jadwalDariTeks } from "./jadwal";
import { stokTersedia, type StokDitahan } from "./stok";

const PESANAN_BERISI = "*, item:pesanan_item!pesanan_item_pesanan_id_fkey(*), bukti:bukti_bayar(status)";

type Jawaban<T> = { data: T | null; error: { message: string } | null };

const PENOLAKAN_DATABASE: Partial<Record<string, { code: KodeGalat; pesan: string }>> = {
  masukan_tidak_valid: { code: "masukan_tidak_valid", pesan: "Isi pesanan tidak lengkap atau tidak sah." },
  tidak_ditemukan: { code: "tidak_ditemukan", pesan: "Kue atau pesanan itu sudah tidak tersedia." },
  stok_kurang: { code: "stok_kurang", pesan: "Stok kue tidak cukup." },
  tanggal_terlalu_dekat: { code: "tanggal_terlalu_dekat", pesan: "Tanggal ambil terlalu dekat atau sudah lewat." },
  tanggal_tutup: { code: "tanggal_tutup", pesan: "Toko tutup di tanggal itu." },
  tanggal_penuh: { code: "tanggal_penuh", pesan: "Pesanan di tanggal itu sudah penuh." },
  jam_tidak_sah: { code: "jam_tidak_sah", pesan: "Jam itu tidak bisa. Pilih jam lain." },
  antar_tidak_tersedia: { code: "antar_tidak_tersedia", pesan: "Toko ini sedang tidak mengantar." },
  status_tidak_sesuai: { code: "status_tidak_sesuai", pesan: "Status pesanan sudah berubah." },
  versi_berubah: { code: "versi_berubah", pesan: "Pesanan sudah berubah. Baca ulang pesanannya dulu." },
  versi_wajib: { code: "versi_wajib", pesan: "Versi pesanan wajib disertakan." },
  revisi_tertunda: { code: "revisi_tertunda", pesan: "Ada usulan perubahan yang menunggu konfirmasi pembeli." },
  kunci_berbeda: { code: "kunci_berbeda", pesan: "Kunci permintaan sudah dipakai untuk isi yang berbeda." },
  harga_berubah: { code: "harga_berubah", pesan: "Harga pesanan sudah berubah. Tampilkan total terbaru dulu." },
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

  async function rpcV2<T>(nama: string, params: Record<string, unknown>, apa: string): Promise<T> {
    const { data, error } = await db.rpc(nama, params);
    if (error) throw galatDatabase(error.message, apa);
    if (data === null) throw new Error(`${apa}: hasil kosong`);
    return data as T;
  }

  async function lampirkanPembayaran(daftar: PesananBerisi[]): Promise<PesananBerisi[]> {
    if (daftar.length === 0) return daftar;
    const bayar = wajib<Pembayaran[]>(
      await db
        .from("pembayaran")
        .select("*")
        .in(
          "pesanan_id",
          daftar.map((p) => p.id),
        ),
      "Membaca pembayaran",
    );
    const peta = new Map(bayar.map((b) => [b.pesanan_id, b]));
    return daftar.map((p) => ({ ...p, pembayaran: peta.get(p.id) ?? null }));
  }

  async function lampirkanRevisi(daftar: PesananBerisi[]): Promise<PesananBerisi[]> {
    if (daftar.length === 0) return daftar;
    const revisi = wajib<
      { id: string; pesanan_id: string; versi_dasar: number; rincian: { total?: number } }[]
    >(
      await db
        .from("revisi_pesanan")
        .select("id, pesanan_id, versi_dasar, rincian")
        .in(
          "pesanan_id",
          daftar.map((p) => p.id),
        )
        .eq("status", "diusulkan"),
      "Membaca revisi terbuka",
    );
    const peta = new Map(revisi.map((r) => [r.pesanan_id, r]));
    return daftar.map((p) => {
      const r = peta.get(p.id);
      return {
        ...p,
        revisiTerbuka: r
          ? { id: r.id, versi_dasar: r.versi_dasar, total: Number(r.rincian?.total ?? 0) }
          : null,
      };
    });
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
        db.from("produk").select("*").eq("toko_id", tokoId).eq("aktif", true).order("urutan").order("nama").returns<Produk[]>(),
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
          .select("id, tanggal_ambil, pelanggan!inner(kanal), pesanan_item!pesanan_item_pesanan_id_fkey!inner(cara_jual)")
          .eq("toko_id", tokoId)
          .in("status", ["menunggu", "disetujui", "diproses", "siap_diambil", "siap_dikirim", "selesai"])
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
      const daftar = wajib(
        await db
          .from("pesanan")
          .select(PESANAN_BERISI)
          .eq("pelanggan_id", pelangganId)
          .order("dibuat_pada", { ascending: false })
          .limit(batas)
          .returns<PesananBerisi[]>(),
        "Membaca pesanan pelanggan",
      );
      return lampirkanRevisi(await lampirkanPembayaran(daftar));
    },

    async simpanDraf({ item, ...pesanan }, kunci) {
      const lama = await db
        .from("pesanan")
        .select("id, versi")
        .eq("pelanggan_id", pesanan.pelanggan_id)
        .eq("status", "draf")
        .maybeSingle<{ id: string; versi: number }>();
      if (lama.error) throw new Error(`Membaca draf: ${lama.error.message}`);

      const hasil = await rpcV2<{ id: string }>(
        "simpan_draf_v2",
        {
          p_toko_id: pesanan.toko_id,
          p_pelanggan_id: pesanan.pelanggan_id,
          p_aktor: `agen:${pesanan.pelanggan_id}`,
          p_kunci: kunci ?? randomUUID(),
          p_tanggal_ambil: pesanan.tanggal_ambil,
          p_jam_ambil: pesanan.jam_ambil,
          p_cara_terima: pesanan.cara_terima,
          p_alamat_antar: pesanan.alamat_antar ?? null,
          p_catatan: pesanan.catatan ?? null,
          p_item: item.map((i) => ({ produk_id: i.produk_id, jumlah: i.jumlah, detail: i.detail ?? {} })),
          p_ongkir: pesanan.ongkir ?? 0,
          p_versi: lama.data?.versi ?? null,
        },
        "Menyimpan draf",
      );
      return bacaPesanan(hasil.id);
    },

    async ajukanPesanan(pesananId, versi, kunci) {
      const pesanan = wajib(
        await db
          .from("pesanan")
          .select("toko_id, pelanggan_id")
          .eq("id", pesananId)
          .single<{ toko_id: string; pelanggan_id: string }>(),
        "Membaca pesanan",
      );
      await rpcV2(
        "ajukan_pesanan_v2",
        {
          p_toko_id: pesanan.toko_id,
          p_pesanan_id: pesananId,
          p_aktor: `agen:${pesanan.pelanggan_id}`,
          p_kunci: kunci ?? randomUUID(),
          p_versi: versi,
        },
        "Mengajukan pesanan",
      );
      return bacaPesanan(pesananId);
    },

    async ajukanPesananLangsung({ item, ...pesanan }, { kunci, totalDikonfirmasi, versi }) {
      const draf = await db
        .from("pesanan")
        .select("versi")
        .eq("toko_id", pesanan.toko_id)
        .eq("pelanggan_id", pesanan.pelanggan_id)
        .eq("status", "draf")
        .maybeSingle<{ versi: number }>();
      if (draf.error) throw new Error(`Membaca draf: ${draf.error.message}`);
      const hasil = await rpcV2<{ id: string }>(
        "ajukan_pesanan_langsung_v2",
        {
          p_toko_id: pesanan.toko_id,
          p_pelanggan_id: pesanan.pelanggan_id,
          p_aktor: `agen:${pesanan.pelanggan_id}`,
          p_kunci: kunci,
          p_tanggal_ambil: pesanan.tanggal_ambil,
          p_jam_ambil: pesanan.jam_ambil,
          p_cara_terima: pesanan.cara_terima,
          p_alamat_antar: pesanan.alamat_antar ?? null,
          p_catatan: pesanan.catatan ?? null,
          p_item: item.map((i) => ({ produk_id: i.produk_id, jumlah: i.jumlah, detail: i.detail ?? {} })),
          p_ongkir: pesanan.ongkir ?? 0,
          p_versi: draf.data?.versi ?? versi,
          p_total_dikonfirmasi: totalDikonfirmasi,
        },
        "Mengajukan pesanan langsung",
      );
      return bacaPesanan(hasil.id);
    },

    async usulRevisi(pelangganId, pesananId, versi, item, kunci) {
      const pesanan = wajib(
        await db
          .from("pesanan")
          .select("toko_id")
          .eq("id", pesananId)
          .eq("pelanggan_id", pelangganId)
          .single<{ toko_id: string }>(),
        "Membaca pesanan",
      );
      return rpcV2<{ revisi_id: string; versi: number; total: number; status: string }>(
        "revisi_pesanan_v2",
        {
          p_toko_id: pesanan.toko_id,
          p_pesanan_id: pesananId,
          p_aktor: `agen:${pelangganId}`,
          p_kunci: kunci,
          p_versi: versi,
          p_aksi: "usul",
          p_item: item,
          p_revisi_id: null,
        },
        "Mengusulkan revisi pesanan",
      );
    },

    async jawabRevisi(pelangganId, revisiId, versi, keputusan, kunci) {
      const revisi = wajib(
        await db
          .from("revisi_pesanan")
          .select("toko_id, pesanan_id")
          .eq("id", revisiId)
          .single<{ toko_id: string; pesanan_id: string }>(),
        "Membaca revisi",
      );
      await wajib(
        await db
          .from("pesanan")
          .select("id")
          .eq("id", revisi.pesanan_id)
          .eq("toko_id", revisi.toko_id)
          .eq("pelanggan_id", pelangganId)
          .single<{ id: string }>(),
        "Memeriksa pemilik pesanan",
      );
      const hasil = await rpcV2<{ revisi_id: string; versi: number; total?: number; status: string }>(
        "revisi_pesanan_v2",
        {
          p_toko_id: revisi.toko_id,
          p_pesanan_id: revisi.pesanan_id,
          p_aktor: `agen:${pelangganId}`,
          p_kunci: kunci,
          p_versi: versi,
          p_aksi: keputusan === "terima" ? "terapkan" : "buang",
          p_item: null,
          p_revisi_id: revisiId,
        },
        "Menjawab revisi pesanan",
      );
      if (typeof hasil.total === "number") return { ...hasil, total: hasil.total };
      const pesanan = wajib(
        await db
          .from("pesanan")
          .select("total")
          .eq("toko_id", revisi.toko_id)
          .eq("id", revisi.pesanan_id)
          .single<{ total: number }>(),
        "Membaca total pesanan",
      );
      return { ...hasil, total: pesanan.total };
    },

    async batalkanPesanan(pelangganId, pesananId, versi, kunci) {
      const pesanan = wajib(
        await db
          .from("pesanan")
          .select("toko_id")
          .eq("id", pesananId)
          .eq("pelanggan_id", pelangganId)
          .single<{ toko_id: string }>(),
        "Membaca pesanan",
      );
      return rpcV2<{
        id: string;
        kode: string;
        status: string;
        versi: number;
        langsung: boolean;
        kasus: boolean;
        kasus_id?: string;
      }>(
        "batalkan_pesanan_v2",
        {
          p_toko_id: pesanan.toko_id,
          p_pesanan_id: pesananId,
          p_pelanggan_id: pelangganId,
          p_aktor: `agen:${pelangganId}`,
          p_kunci: kunci,
          p_versi: versi,
        },
        "Membatalkan pesanan",
      );
    },

    async tandaiPerluDibalas(pelangganId) {
      const { error } = await db.rpc("catat_perlu_dibalas_v3", { p_pelanggan_id: pelangganId });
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
          .in("status", ["menunggu", "disetujui", "diproses", "siap_diambil", "siap_dikirim", "ditolak", "selesai"])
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
      const jadwal = perubahan.jam_buka === undefined ? {} : jadwalDariTeks(perubahan.jam_buka);
      return wajib(
        await db.from("toko").update({ ...perubahan, ...jadwal }).eq("id", tokoId).select("*").single<Toko>(),
        "Mengubah toko",
      );
    },

    simpanProduk(tokoId, produkId, isi) {
      return untukAgen(produkId ? ubahProduk(tokoId, produkId, isi) : buatProduk(tokoId, { ...isi, aktif: true }));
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

    async hapusPengetahuan(tokoId, id) {
      const { error } = await db.from("pengetahuan").delete().eq("id", id).eq("toko_id", tokoId);
      if (error) throw new Error(`Menghapus aturan toko: ${error.message}`);
    },

    async catatJejak(jejak) {
      const { error } = await db.from("jejak_agen").insert(jejak);
      if (error) console.error(`Jejak agen gagal dicatat: ${error.message}`);
    },
  };
}
