import "server-only";
import type { BuktiBayar, JejakAgen, Pelanggan, Pesan, PesananDetail, PesananItem, PesananRingkas, PesananTerjadwal, StatusPesanan } from "@/lib/tipe";
import { UANG_BELUM_MASUK } from "@/lib/agen/bukti-bayar";
import { alamatBukti } from "@/lib/pembayaran";
import { kirimKedaluwarsa, kirimNota, kirimPenolakan, kirimUangBelumMasuk } from "@/lib/whatsapp";
import { GalatApi, galatDariDatabase, hasilWajib } from "./galat";
import { dbServer } from "./klien";

const BATAS_PESAN = 200;

type BarisRingkas = Omit<PesananRingkas, "jumlah_item"> & { pesanan_item: Pick<PesananItem, "jumlah">[] };

export async function daftarPesanan(
  tokoId: string,
  saring: { status?: StatusPesanan; tanggal?: string },
): Promise<PesananRingkas[]> {
  let kueri = dbServer()
    .from("pesanan")
    .select("*, pelanggan!inner(id, nama, kanal), pesanan_item(jumlah), bukti:bukti_bayar(status)")
    .eq("toko_id", tokoId)
    .neq("status", "draf")
    .order("dibuat_pada", { ascending: false })
    .limit(300);
  if (saring.status) kueri = kueri.eq("status", saring.status);
  if (saring.tanggal) kueri = kueri.eq("tanggal_ambil", saring.tanggal);
  const baris: BarisRingkas[] = hasilWajib(await kueri, "Membaca pesanan");
  return baris.map(({ pesanan_item, ...pesanan }) => ({
    ...pesanan,
    jumlah_item: pesanan_item.reduce((jumlah, item) => jumlah + item.jumlah, 0),
  }));
}

export async function jadwalPesanan(tokoId: string, dari: string, sampai: string): Promise<PesananTerjadwal[]> {
  return hasilWajib<PesananTerjadwal[]>(
    await dbServer()
      .from("pesanan")
      .select("id, kode, status, tanggal_ambil, jam_ambil, cara_terima, alamat_antar, catatan, pelanggan!inner(nama), item:pesanan_item(nama_produk, jumlah, detail)")
      .eq("toko_id", tokoId)
      .in("status", ["menunggu", "disetujui", "selesai"])
      .neq("pelanggan.kanal", "uji")
      .gte("tanggal_ambil", dari)
      .lte("tanggal_ambil", sampai)
      .order("tanggal_ambil")
      .order("jam_ambil")
      .order("dibuat_pada")
      .overrideTypes<PesananTerjadwal[], { merge: false }>(),
    "Membaca jadwal pesanan",
  );
}

type PesananBerbukti = Omit<PesananDetail, "pesan" | "jejak" | "bukti"> & {
  bukti: Pick<BuktiBayar, "id" | "status" | "foto" | "temuan" | "dibuat_pada">[];
};

export async function detailPesanan(tokoId: string, id: string): Promise<PesananDetail> {
  const db = dbServer();
  const pesanan = hasilWajib(
    await db
      .from("pesanan")
      .select("*, pelanggan!inner(*), item:pesanan_item(*), bukti:bukti_bayar(id, status, foto, temuan, dibuat_pada)")
      .eq("toko_id", tokoId)
      .eq("id", id)
      .neq("status", "draf")
      .order("dibuat_pada", { referencedTable: "bukti", ascending: false })
      .maybeSingle<PesananBerbukti>(),
    "Membaca pesanan",
  );
  const pelanggan: Pelanggan = pesanan.pelanggan;
  const [bukti, pesan, jejak] = await Promise.all([
    Promise.all(pesanan.bukti.map(async ({ foto, ...sisa }) => ({ ...sisa, foto_url: await alamatBukti(foto) }))),
    db
      .from("pesan")
      .select("*")
      .eq("pelanggan_id", pelanggan.id)
      .order("dibuat_pada", { ascending: false })
      .limit(BATAS_PESAN),
    db
      .from("jejak_agen")
      .select("*")
      .eq("toko_id", tokoId)
      .eq("pelanggan_id", pelanggan.id)
      .or(`pesanan_id.is.null,pesanan_id.eq.${id}`)
      .order("dibuat_pada")
      .limit(BATAS_PESAN),
  ]);
  return {
    ...pesanan,
    bukti,
    pesan: hasilWajib<Pesan[]>(pesan, "Membaca percakapan").reverse(),
    jejak: hasilWajib<JejakAgen[]>(jejak, "Membaca langkah agen"),
  };
}

export async function setujuiPesanan(tokoId: string, id: string): Promise<PesananDetail> {
  const { error } = await dbServer().rpc("setujui_pesanan", { p_toko_id: tokoId, p_pesanan_id: id });
  if (error) throw galatDariDatabase(error.message, "Menerima pesanan");
  await kirimNota(id).catch((galat: unknown) => console.error("Nota gagal dikirim", galat));
  return detailPesanan(tokoId, id);
}

async function pindahStatus(
  tokoId: string,
  id: string,
  dari: StatusPesanan,
  perubahan: { status: StatusPesanan; alasan_tolak?: string },
): Promise<void> {
  const berubah: { id: string }[] = hasilWajib(
    await dbServer()
      .from("pesanan")
      .update(perubahan)
      .eq("toko_id", tokoId)
      .eq("id", id)
      .eq("status", dari)
      .select("id"),
    "Mengubah status pesanan",
  );
  if (berubah.length > 0) return;
  await detailPesanan(tokoId, id);
  throw new GalatApi("status_tidak_sesuai");
}

export async function tolakPesanan(tokoId: string, id: string, alasan: string): Promise<PesananDetail> {
  await pindahStatus(tokoId, id, "menunggu", { status: "ditolak", alasan_tolak: alasan });
  await kirimPenolakan(id).catch((galat: unknown) => console.error("Kabar penolakan gagal dikirim", galat));
  const pesanan = await detailPesanan(tokoId, id);
  if (pesanan.bukti.every((b) => b.status === "tidak_cocok")) return pesanan;
  hasilWajib(
    await dbServer().from("pelanggan").update({ perlu_dibalas: true }).eq("id", pesanan.pelanggan_id).select("id"),
    "Menandai pengembalian uang",
  );
  return detailPesanan(tokoId, id);
}

export async function tandaiUangBelumMasuk(tokoId: string, id: string): Promise<PesananDetail> {
  const pesanan = await detailPesanan(tokoId, id);
  const diperiksa = pesanan.bukti.filter((b) => b.status !== "tidak_cocok");
  if (pesanan.status !== "menunggu" || diperiksa.length === 0) throw new GalatApi("status_tidak_sesuai");
  await Promise.all(
    diperiksa.map(async ({ id: buktiId, temuan }) =>
      hasilWajib(
        await dbServer()
          .from("bukti_bayar")
          .update({ status: "tidak_cocok", temuan: [UANG_BELUM_MASUK, ...temuan] })
          .eq("toko_id", tokoId)
          .eq("id", buktiId)
          .select("id"),
        "Menandai uang belum masuk",
      ),
    ),
  );
  await kirimUangBelumMasuk(id).catch((galat: unknown) => console.error("Kabar uang belum masuk gagal dikirim", galat));
  return detailPesanan(tokoId, id);
}

export async function selesaikanPesanan(tokoId: string, id: string): Promise<PesananDetail> {
  await pindahStatus(tokoId, id, "disetujui", { status: "selesai" });
  return detailPesanan(tokoId, id);
}

export async function kirimUlangNota(tokoId: string, id: string): Promise<PesananDetail> {
  const pesanan = await detailPesanan(tokoId, id);
  if (!["disetujui", "selesai"].includes(pesanan.status) || pesanan.nota_terkirim) {
    throw new GalatApi("status_tidak_sesuai");
  }
  await kirimNota(id).catch((galat: unknown) => console.error("Nota gagal dikirim", galat));
  return detailPesanan(tokoId, id);
}

export async function batalkanYangTelatBayar(): Promise<void> {
  const batal = hasilWajib<string[]>(await dbServer().rpc("batalkan_kedaluwarsa"), "Membatalkan pesanan telat bayar");
  const kabar = await Promise.allSettled(batal.map(kirimKedaluwarsa));
  for (const k of kabar) if (k.status === "rejected") console.error("Kabar batal otomatis gagal dikirim", k.reason);
}
