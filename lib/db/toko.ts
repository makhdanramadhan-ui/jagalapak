import "server-only";
import { z } from "zod";
import { alamatToko, hitungKemajuan } from "@/lib/agen";
import type { Pengetahuan, TanggalTutup, Toko, TokoPenjual } from "@/lib/tipe";
import { normalisasiWarna } from "@/lib/warna";
import { GalatApi, galatDariDatabase, hasilWajib } from "./galat";
import { simpanFotoPublik, type Gambar } from "./gambar";
import { dbServer } from "./klien";

export const skemaPreferensiPush = z
  .strictObject({
    pesanan: z.boolean(),
    percakapan: z.boolean(),
    pembayaran: z.boolean(),
    refund: z.boolean(),
  })
  .partial();

export const skemaToko = z
  .object({
    nama: z.string().trim().min(1).max(80),
    deskripsi: z.string().trim().max(500),
    alamat: z.string().trim().max(300),
    jam_buka: z.string().trim().max(120),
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

export function tokoPenjual(toko: Toko): TokoPenjual {
  const { pemilik_id: _pemilik, wa_phone_number_id: _wa, nomor_whatsapp: _nomor, ig_account_id: _ig, ...aman } = toko;
  void _pemilik;
  void _wa;
  void _nomor;
  void _ig;
  return { ...aman, instagram_terhubung: Boolean(toko.ig_account_id) };
}

export async function ubahToko(toko: Toko, isi: z.output<typeof skemaToko>): Promise<Toko> {
  const gabungan = isi.preferensi_push
    ? { ...isi, preferensi_push: { ...toko.preferensi_push, ...isi.preferensi_push } }
    : isi;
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
): Promise<TanggalTutup> {
  return hasilWajib(
    await dbServer()
      .from("tanggal_tutup")
      .upsert({ toko_id: tokoId, tanggal, alasan: alasan || null })
      .select("*")
      .single<TanggalTutup>(),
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
