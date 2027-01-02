import "server-only";
import { z } from "zod";
import { alamatToko, hitungKemajuan } from "@/lib/agen";
import { NAMA_HARI, tulisHariBuka } from "@/lib/agen/hari-buka";
import { jadwalDariTeks } from "@/lib/agen/jadwal";
import type { Pengetahuan, TanggalTutup, TanggalTutupTersimpan, Toko, TokoPenjual } from "@/lib/tipe";
import { normalisasiWarna } from "@/lib/warna";
import { GalatApi, galatDariDatabase, hasilWajib } from "./galat";
import { periksaFotoToko, simpanFotoPublik, type Gambar } from "./gambar";
import { dbServer } from "./klien";
import { rpcV2 } from "./v2";

export const skemaPreferensiPush = z
  .strictObject({
    pesanan: z.boolean(),
    percakapan: z.boolean(),
    pembayaran: z.boolean(),
    refund: z.boolean(),
  })
  .partial();

const pukul = z.string().regex(/^(?:(?:[01]\d|2[0-3]):[0-5]\d|24:00)(?::00)?$/).transform((jam) => jam.slice(0, 5)).nullable();
const fotoToko = z.string().max(2048).url().nullable();

export const skemaToko = z
  .object({
    nama: z.string().trim().min(1).max(80),
    deskripsi: z.string().trim().max(500),
    alamat: z.string().trim().max(300),
    jam_buka: z.string().trim().max(120),
    buka_pukul: pukul,
    tutup_pukul: pukul,
    hari_buka: z.array(z.number().int().min(0).max(6)).min(1).max(7).refine((hari) => new Set(hari).size === hari.length),
    gaya: z.enum(["klasik", "galeri", "ringkas"]),
    logo_url: fotoToko,
    foto_sampul: fotoToko,
    gaya_bahasa: z.enum(["santai", "sopan"]),
    warna: z
      .string()
      .trim()
      .transform((nilai) => normalisasiWarna(nilai) ?? "")
      .refine((nilai) => nilai.length > 0, "Warna tidak dikenali. Gunakan nama warna atau kode hex seperti #7c3aed."),
    minimal_hari_pesan: z.number().int().min(0).max(60),
    kapasitas_harian: z.number().int().min(1).max(1000).nullable(),
    cara_bayar: z.enum(["di_muka", "saat_ambil"]),
    rekening: z.string().trim().max(1500),
    nama_penerima: z.string().trim().max(80),
    ongkir: z.number().int().min(0).max(1_000_000).nullable(),
    wilayah_antar: z.string().trim().max(120),
    preferensi_push: skemaPreferensiPush,
  })
  .partial()
  .refine((isi) => Object.keys(isi).length > 0);

export const skemaPengetahuan = z.object({
  topik: z.string().trim().min(1).max(60),
  isi: z.string().trim().min(1).max(500),
});

export const skemaTanggal = z.iso.date();
export const skemaTanggalTutup = z.object({
  tanggal: skemaTanggal,
  alasan: z.string().trim().max(120).nullish(),
});

export async function tokoPenjual(toko: Toko): Promise<TokoPenjual> {
  const {
    id, nama, slug, deskripsi, alamat, jam_buka, gaya_bahasa, gaya,
    warna, minimal_hari_pesan, kapasitas_harian, status, langkah_dilewati, cara_bayar, qris_url, rekening,
    nama_penerima, ongkir, wilayah_antar, logo_url, foto_sampul, preferensi_push,
  } = toko;
  const { buka_pukul, tutup_pukul, hari_buka } = toko.buka_pukul ? toko : jadwalDariTeks(jam_buka);
  return {
    id, nama, slug, deskripsi, alamat, jam_buka, buka_pukul, tutup_pukul, hari_buka, gaya_bahasa, gaya,
    warna, minimal_hari_pesan, kapasitas_harian, status, langkah_dilewati, cara_bayar, qris_url, rekening,
    nama_penerima, ongkir, wilayah_antar, logo_url, foto_sampul, preferensi_push,
    instagram_terhubung: Boolean(toko.ig_account_id),
    kemajuan: await hitungKemajuan(toko.id),
  };
}

function ubahJadwal(toko: Toko, isi: z.output<typeof skemaToko>) {
  if (isi.hari_buka === undefined && isi.buka_pukul === undefined && isi.tutup_pukul === undefined) {
    return isi.jam_buka === undefined || isi.jam_buka === toko.jam_buka ? {} : jadwalDariTeks(isi.jam_buka);
  }
  const lama = toko.buka_pukul ? toko : jadwalDariTeks(toko.jam_buka);
  const buka = isi.buka_pukul === undefined ? lama.buka_pukul?.slice(0, 5) ?? null : isi.buka_pukul;
  const tutup = isi.tutup_pukul === undefined ? lama.tutup_pukul?.slice(0, 5) ?? null : isi.tutup_pukul;
  if ((buka === null) !== (tutup === null) || (buka && tutup && buka >= tutup)) {
    throw new GalatApi("masukan_tidak_valid", "Isi kedua jam. Jam tutup harus setelah jam buka.");
  }
  const hari_buka = isi.hari_buka ?? lama.hari_buka ?? toko.hari_buka ?? [0, 1, 2, 3, 4, 5, 6];
  const hari = tulisHariBuka(NAMA_HARI.filter((_, i) => hari_buka.includes(i)));
  const jam_buka = buka ? hari + ", " + buka + "-" + tutup : hari;
  return { hari_buka, buka_pukul: buka, tutup_pukul: tutup, jam_buka };
}

export async function ubahToko(toko: Toko, isi: z.output<typeof skemaToko>): Promise<Toko> {
  const gabungan = { ...isi, ...ubahJadwal(toko, isi) };
  if (isi.preferensi_push) gabungan.preferensi_push = { ...toko.preferensi_push, ...isi.preferensi_push };
  if (isi.logo_url) await periksaFotoToko(toko.id + "/logo", isi.logo_url);
  if (isi.foto_sampul) await periksaFotoToko(toko.id + "/sampul", isi.foto_sampul);
  const berikutnya = { ...toko, ...gabungan };
  if (berikutnya.cara_bayar === "di_muka" && !berikutnya.qris_url && !berikutnya.rekening) {
    throw new GalatApi("masukan_tidak_valid", "Pasang foto QRIS atau isi nomor rekening dulu.");
  }
  const gantiAlamat = isi.nama !== undefined && isi.nama !== toko.nama && toko.status === "persiapan";
  const perubahan = gantiAlamat ? { ...gabungan, slug: await alamatToko(toko.id, isi.nama!) } : gabungan;
  return hasilWajib(
    await dbServer().from("toko").update(perubahan).eq("id", toko.id).select("*").single<Toko>(),
    "Mengubah toko",
  );
}

export async function pasangLogo(tokoId: string, gambar: Gambar): Promise<Toko> {
  const logo_url = await simpanFotoPublik(`${tokoId}/logo`, gambar);
  return hasilWajib(
    await dbServer().from("toko").update({ logo_url }).eq("id", tokoId).select("*").single<Toko>(),
    "Memasang logo",
  );
}

export async function pasangSampul(tokoId: string, gambar: Gambar): Promise<Toko> {
  const foto_sampul = await simpanFotoPublik(tokoId + "/sampul", gambar);
  return hasilWajib(
    await dbServer().from("toko").update({ foto_sampul }).eq("id", tokoId).select("*").single<Toko>(),
    "Memasang sampul",
  );
}

export async function bukaToko(toko: Toko): Promise<Toko> {
  if (toko.status === "aktif") throw new GalatApi("toko_sudah_aktif");
  if (!(await hitungKemajuan(toko.id)).siap_dibuka) throw new GalatApi("persiapan_belum_lengkap");
  return hasilWajib(
    await dbServer().from("toko").update({ status: "aktif" }).eq("id", toko.id).select("*").single<Toko>(),
    "Membuka toko",
  );
}

export async function daftarPengetahuan(tokoId: string): Promise<Pengetahuan[]> {
  return hasilWajib(
    await dbServer().from("pengetahuan").select("*").eq("toko_id", tokoId).order("topik"),
    "Membaca aturan toko",
  );
}

export async function simpanPengetahuan(tokoId: string, isi: z.output<typeof skemaPengetahuan>): Promise<Pengetahuan> {
  const lama = (await daftarPengetahuan(tokoId)).find((p) => p.topik.toLowerCase() === isi.topik.toLowerCase());
  return hasilWajib(
    await dbServer()
      .from("pengetahuan")
      .upsert({ toko_id: tokoId, topik: lama?.topik ?? isi.topik, isi: isi.isi }, { onConflict: "toko_id,topik" })
      .select("*")
      .single<Pengetahuan>(),
    "Menyimpan aturan toko",
  );
}

export async function hapusPengetahuan(tokoId: string, id: string): Promise<Pengetahuan> {
  return hasilWajib(
    await dbServer().from("pengetahuan").delete().eq("toko_id", tokoId).eq("id", id).select("*").maybeSingle<Pengetahuan>(),
    "Menghapus aturan toko",
  );
}

export async function daftarTanggalTutup(tokoId: string): Promise<TanggalTutup[]> {
  return hasilWajib(
    await dbServer().from("tanggal_tutup").select("*").eq("toko_id", tokoId).order("tanggal"),
    "Membaca tanggal tutup",
  );
}

export async function simpanTanggalTutup(
  tokoId: string,
  { tanggal, alasan }: z.output<typeof skemaTanggalTutup>,
): Promise<TanggalTutupTersimpan> {
  return rpcV2<TanggalTutupTersimpan>(
    "simpan_tanggal_tutup_v3",
    {
      p_toko_id: tokoId,
      p_tanggal: tanggal,
      p_alasan: alasan || null,
    },
    "Menyimpan tanggal tutup",
  );
}

export async function hapusTanggalTutup(tokoId: string, tanggal: string): Promise<TanggalTutup> {
  return hasilWajib(
    await dbServer()
      .from("tanggal_tutup")
      .delete()
      .eq("toko_id", tokoId)
      .eq("tanggal", tanggal)
      .select("*")
      .maybeSingle<TanggalTutup>(),
    "Menghapus tanggal tutup",
  );
}

export async function daftarkanAkun(email: string, sandi: string): Promise<void> {
  const { error } = await dbServer().auth.admin.createUser({ email, password: sandi, email_confirm: true });
  if (error?.code === "email_exists") throw new GalatApi("email_terpakai");
  if (error?.code === "weak_password") throw new GalatApi("masukan_tidak_valid", "Kata sandinya terlalu mudah ditebak.");
  if (error) throw galatDariDatabase(error.message, "Mendaftarkan akun");
}
