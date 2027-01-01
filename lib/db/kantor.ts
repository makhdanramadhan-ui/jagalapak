import "server-only";
import { GalatAlat, type KodeGalat } from "@/lib/agen/galat";
import type { Kantor, PesananToko } from "@/lib/agen/kantor";
import type { Toko } from "@/lib/tipe";
import { GalatApi, hasilWajib } from "./galat";
import { dbServer } from "./klien";
import { daftarPercakapan } from "./percakapan";
import { selesaikanPesanan, setujuiPesanan, siapkanPesanan, tolakPesanan } from "./pesanan";
import { ringkasanPenjualan } from "./penjualan";
import { buatProduk, daftarProduk, ubahProduk } from "./produk";
import {
  daftarPengetahuan,
  daftarTanggalTutup,
  hapusPengetahuan,
  hapusTanggalTutup,
  simpanPengetahuan,
  simpanTanggalTutup,
  ubahToko,
} from "./toko";

const BATAS_AKTIF = 200;
const BATAS_LEWAT = 15;

async function untukAgen<T>(kerja: Promise<T>): Promise<T> {
  try {
    return await kerja;
  } catch (galat) {
    throw galat instanceof GalatApi ? new GalatAlat(galat.code as KodeGalat, galat.message) : galat;
  }
}

async function pesananTerkini(tokoId: string): Promise<PesananToko[]> {
  const kueri = () =>
    dbServer()
      .from("pesanan")
      .select("*, pelanggan!inner(nama), item:pesanan_item!pesanan_item_pesanan_id_fkey(nama_produk, jumlah, detail), bukti:bukti_bayar(status, temuan)")
      .eq("toko_id", tokoId)
      .neq("pelanggan.kanal", "uji");
  const [aktif, lewat] = await Promise.all([
    kueri()
      .in("status", ["menunggu", "disetujui", "diproses", "siap_diambil", "siap_dikirim"])
      .order("tanggal_ambil")
      .limit(BATAS_AKTIF)
      .overrideTypes<PesananToko[], { merge: false }>(),
    kueri()
      .in("status", ["selesai", "ditolak", "dibatalkan"])
      .order("dibuat_pada", { ascending: false })
      .limit(BATAS_LEWAT)
      .overrideTypes<PesananToko[], { merge: false }>(),
  ]);
  return [
    ...hasilWajib<PesananToko[]>(aktif, "Membaca pesanan aktif"),
    ...hasilWajib<PesananToko[]>(lewat, "Membaca pesanan lama"),
  ];
}

async function tokoTerbaru(id: string): Promise<Toko> {
  return hasilWajib(await dbServer().from("toko").select("*").eq("id", id).single<Toko>(), "Membaca toko");
}

export function kantorToko(tokoId: string): Kantor {
  return {
    toko: () => tokoTerbaru(tokoId),
    produk: () => daftarProduk(tokoId),
    aturan: () => daftarPengetahuan(tokoId),
    tanggalTutup: () => daftarTanggalTutup(tokoId),
    pesanan: () => pesananTerkini(tokoId),
    penjualan: (dari, sampai) => ringkasanPenjualan(tokoId, dari, sampai),
    chatPerluDibalas: () => daftarPercakapan(tokoId, true),

    ubahToko: async (isi) => untukAgen(ubahToko(await tokoTerbaru(tokoId), isi)),
    tambahProduk: (isi) => untukAgen(buatProduk(tokoId, { ...isi, aktif: true })),
    ubahProduk: (id, isi) => untukAgen(ubahProduk(tokoId, id, isi)),
    simpanAturan: (topik, isi) => untukAgen(simpanPengetahuan(tokoId, { topik, isi })),
    hapusAturan: (id) => untukAgen(hapusPengetahuan(tokoId, id)),
    tutupTanggal: (tanggal) => untukAgen(simpanTanggalTutup(tokoId, { tanggal })),
    bukaTanggal: (tanggal) => untukAgen(hapusTanggalTutup(tokoId, tanggal)),
    terima: (id, versi) => untukAgen(setujuiPesanan(tokoId, id, versi)),
    tolak: (id, versi, alasan) => untukAgen(tolakPesanan(tokoId, id, versi, alasan)),
    siapkan: (id, versi) => untukAgen(siapkanPesanan(tokoId, id, versi)),
    selesaikan: (id, versi) => untukAgen(selesaikanPesanan(tokoId, id, versi)),
  };
}
