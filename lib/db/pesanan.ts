import "server-only";
import type {
  BuktiBayar,
  JejakAgen,
  KandidatBukti,
  Kasus,
  Pelanggan,
  Pembayaran,
  Pesan,
  PesananDetail,
  PesananItem,
  PesananRingkas,
  PesananTerjadwal,
  Refund,
  Reservasi,
  RevisiPesanan,
  StatusPesanan,
} from "@/lib/tipe";
import { susunInstruksi } from "@/lib/kiriman";
import { alamatBukti, simpanBuktiPrivat } from "./bukti";
import type { Gambar } from "./gambar";
import { kirimKedaluwarsa, kirimPesan } from "@/lib/whatsapp";
import { GalatApi, hasilWajib } from "./galat";
import { dbServer } from "./klien";
import { aktorPenjual, aktorSistem, kunciBaru, panggilPesanana, rpcV2 } from "./v2";

const BATAS_PESAN = 200;

type BarisPesanan = {
  id: string;
  toko_id: string;
  kode: string;
  pelanggan_id: string;
  status: StatusPesanan;
  versi: number;
  perlu_rekonsiliasi: boolean;
  tanggal_ambil: string;
  jam_ambil: string | null;
  cara_terima: "ambil" | "antar";
  alamat_antar: string | null;
  ongkir: number;
  diajukan_pada: string | null;
  selesai_pada: string | null;
  dibatalkan_pada: string | null;
  alasan_batal: string | null;
  total: number;
  catatan: string | null;
  alasan_tolak: string | null;
  nota_terkirim: boolean;
  dibuat_pada: string;
  diputuskan_pada: string | null;
  pelanggan: Pick<Pelanggan, "id" | "nama" | "kanal">;
  pesanan_item: Pick<PesananItem, "jumlah">[];
  bukti: Pick<BuktiBayar, "status">[];
};

type BarisDetail = Omit<BarisPesanan, "pelanggan" | "pesanan_item" | "bukti"> & {
  pelanggan: Pick<Pelanggan, "id" | "nama" | "kanal">;
  item: PesananItem[];
  bukti: (Pick<BuktiBayar, "id" | "status" | "foto" | "dihapus_pada" | "temuan" | "dibuat_pada" | "tepat_waktu" | "nomor_percobaan" | "dikirim_pada"> & { pesan_id: string | null })[];
};

function dtoPembayaran(baris: Pembayaran, percobaan = 0): Pembayaran {
  return {
    id: baris.id,
    toko_id: baris.toko_id,
    pesanan_id: baris.pesanan_id,
    metode: baris.metode,
    status: baris.status,
    nominal: baris.nominal,
    dana_diterima: baris.dana_diterima,
    tujuan_snapshot: baris.tujuan_snapshot ?? {},
    durasi_detik: baris.durasi_detik,
    instruksi_terkirim_pada: baris.instruksi_terkirim_pada,
    kedaluwarsa_pada: baris.kedaluwarsa_pada,
    lunas_pada: baris.lunas_pada,
    dibuat_pada: baris.dibuat_pada,
    diperbarui_pada: baris.diperbarui_pada,
    percobaan,
  };
}

async function pembayaranUntuk(tokoId: string, pesananIds: string[]): Promise<Map<string, Pembayaran>> {
  if (pesananIds.length === 0) return new Map();
  const baris = hasilWajib<Pembayaran[]>(
    await dbServer().from("pembayaran").select("*").eq("toko_id", tokoId).in("pesanan_id", pesananIds),
    "Membaca pembayaran",
  );
  return new Map(baris.map((b) => [b.pesanan_id, b]));
}

export async function daftarPesanan(
  tokoId: string,
  saring: { status?: StatusPesanan; tanggal?: string },
): Promise<PesananRingkas[]> {
  let kueri = dbServer()
    .from("pesanan")
    .select(
      "id, toko_id, kode, pelanggan_id, status, versi, perlu_rekonsiliasi, tanggal_ambil, jam_ambil, cara_terima, alamat_antar, ongkir, diajukan_pada, selesai_pada, dibatalkan_pada, alasan_batal, total, catatan, alasan_tolak, nota_terkirim, dibuat_pada, diputuskan_pada, pelanggan!inner(id, nama, kanal), pesanan_item!pesanan_item_pesanan_id_fkey(jumlah), bukti:bukti_bayar(status)",
    )
    .eq("toko_id", tokoId)
    .neq("status", "draf")
    .order("dibuat_pada", { ascending: false })
    .limit(300);
  if (saring.status) kueri = kueri.eq("status", saring.status);
  if (saring.tanggal) kueri = kueri.eq("tanggal_ambil", saring.tanggal);
  const baris = hasilWajib<BarisPesanan[]>(
    await kueri.overrideTypes<BarisPesanan[], { merge: false }>(),
    "Membaca pesanan",
  );
  const pembayaran = await pembayaranUntuk(
    tokoId,
    baris.map((b) => b.id),
  );
  return baris.map(({ pesanan_item, bukti, ...pesanan }) => ({
    ...pesanan,
    jumlah_item: pesanan_item.reduce((jumlah, item) => jumlah + item.jumlah, 0),
    bukti,
    pembayaran: (() => {
      const bayar = pembayaran.get(pesanan.id);
      if (!bayar) return null;
      const gagal = bukti.filter((b) => b.status === "tidak_cocok").length;
      return dtoPembayaran(bayar, gagal);
    })(),
  }));
}

export async function jadwalPesanan(tokoId: string, dari: string, sampai: string): Promise<PesananTerjadwal[]> {
  return hasilWajib<PesananTerjadwal[]>(
    await dbServer()
      .from("pesanan")
      .select(
        "id, kode, status, tanggal_ambil, jam_ambil, cara_terima, alamat_antar, catatan, pelanggan!inner(nama), item:pesanan_item!pesanan_item_pesanan_id_fkey(nama_produk, jumlah, detail)",
      )
      .eq("toko_id", tokoId)
      .in("status", ["menunggu", "disetujui", "diproses", "siap_diambil", "siap_dikirim", "selesai"])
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

export async function detailPesanan(tokoId: string, id: string): Promise<PesananDetail> {
  const db = dbServer();
  const pesanan = hasilWajib<BarisDetail>(
    await db
      .from("pesanan")
      .select(
        "id, toko_id, kode, pelanggan_id, status, versi, perlu_rekonsiliasi, tanggal_ambil, jam_ambil, cara_terima, alamat_antar, ongkir, diajukan_pada, selesai_pada, dibatalkan_pada, alasan_batal, total, catatan, alasan_tolak, nota_terkirim, dibuat_pada, diputuskan_pada, pelanggan!inner(id, nama, kanal), item:pesanan_item!pesanan_item_pesanan_id_fkey(*), bukti:bukti_bayar(id, status, foto, pesan_id, dihapus_pada, temuan, dibuat_pada, tepat_waktu, nomor_percobaan, dikirim_pada)",
      )
      .eq("toko_id", tokoId)
      .eq("id", id)
      .neq("status", "draf")
      .maybeSingle<BarisDetail>(),
    "Membaca pesanan",
  );
  const pelanggan = pesanan.pelanggan;
  const [bukti, pesan, jejak, bayar, kasus, refund, reservasi, revisi, gangguan, kandidat] = await Promise.all([
    Promise.all(
      pesanan.bukti
        .toSorted((a, b) => b.dibuat_pada.localeCompare(a.dibuat_pada))
        .map(async ({ foto, dihapus_pada, ...sisa }) => ({
          ...sisa,
          foto_url: dihapus_pada ? null : await alamatBukti(tokoId, id, foto, sisa.pesan_id),
        })),
    ),
    db.from("pesan").select("id, arah, isi, dibuat_pada, foto_url").eq("pelanggan_id", pelanggan.id).order("dibuat_pada", { ascending: false }).limit(BATAS_PESAN),
    db
      .from("jejak_agen")
      .select("id,toko_id,agen,pelanggan_id,pesanan_id,alat,durasi_ms,dibuat_pada")
      .eq("toko_id", tokoId)
      .eq("pelanggan_id", pelanggan.id)
      .or(`pesanan_id.is.null,pesanan_id.eq.${id}`)
      .order("dibuat_pada")
      .limit(BATAS_PESAN),
    db.from("pembayaran").select("*").eq("toko_id", tokoId).eq("pesanan_id", id).maybeSingle<Pembayaran>(),
    db.from("kasus_pesanan").select("*").eq("toko_id", tokoId).eq("pesanan_id", id).order("dibuat_pada"),
    db.from("refund").select("*").eq("toko_id", tokoId).eq("pesanan_id", id).order("dibuat_pada"),
    db.from("reservasi").select("*").eq("toko_id", tokoId).eq("pesanan_id", id).order("dibuat_pada"),
    db.from("revisi_pesanan").select("*").eq("toko_id", tokoId).eq("pesanan_id", id).order("dibuat_pada", { ascending: false }),
    db.from("notifikasi").select("kategori").match({ toko_id: tokoId, pesanan_id: id, perlu_tindakan: true })
      .in("kategori", ["kirim_instruksi_ditolak", "kirim_instruksi_periksa", "kirim_instruksi_tak_pasti",
        "kirim_nota_ditolak", "kirim_nota_periksa", "kirim_nota_tak_pasti"])
      .is("selesai_pada", null).order("dibuat_pada", { ascending: false }).limit(1),
    db.rpc("kandidat_bukti_v2", { p_toko_id: tokoId, p_pesanan_id: id }),
  ]);
  const daftarBukti = bukti;
  const { pelanggan: _pelanggan, item, bukti: _bukti, ...sisaPesanan } = pesanan;
  void _pelanggan;
  void _bukti;
  const pembayaran = (bayar.error ? null : bayar.data) as Pembayaran | null;
  const jumlahGagal = daftarBukti.filter((b) => b.status === "tidak_cocok").length;
  return {
    ...sisaPesanan,
    gangguan_kiriman: hasilWajib<{ kategori: string }[]>(gangguan, "Membaca status kiriman")[0]?.kategori,
    pelanggan: { id: pelanggan.id, nama: pelanggan.nama, kanal: pelanggan.kanal },
    item,
    bukti: daftarBukti,
    pesan: [...hasilWajib<Pick<Pesan, "id" | "arah" | "isi" | "dibuat_pada" | "foto_url">[]>(
      pesan,
      "Membaca percakapan",
    )].toReversed(),
    jejak: hasilWajib<Omit<JejakAgen, "masukan" | "hasil">[]>(jejak, "Membaca langkah agen").map(j => ({...j, masukan:null, hasil:null})),
    pembayaran: pembayaran ? dtoPembayaran(pembayaran, jumlahGagal) : null,
    kasus: kasus.error ? [] : (kasus.data as Kasus[]),
    refund: refund.error ? [] : await Promise.all((refund.data as Refund[]).map(async ({ foto, ...r }) => ({
      ...r, foto: null, foto_url: r.dihapus_pada ? null : await alamatBukti(tokoId, id, foto),
    }))),
    reservasi: reservasi.error ? [] : (reservasi.data as Reservasi[]),
    revisi: revisi.error ? [] : (revisi.data as RevisiPesanan[]),
    kandidat_bukti: kandidat.error
      ? []
      : await Promise.all(
          ((kandidat.data ?? []) as { pesan_id: string; foto: string | null; dikirim_pada: string; alasan: string }[]).map(
            async (k): Promise<KandidatBukti> => ({
              pesan_id: k.pesan_id,
              foto_url: await alamatBukti(tokoId, k.pesan_id, k.foto),
              dikirim_pada: k.dikirim_pada,
              alasan: k.alasan,
            }),
          ),
        ),
  };
}

export async function setujuiPesanan(
  tokoId: string,
  id: string,
  versi: number,
  kunci: string = kunciBaru(),
): Promise<PesananDetail> {
  await rpcV2(
    "setujui_pesanan_v2",
    { p_toko_id: tokoId, p_pesanan_id: id, p_aktor: aktorPenjual(tokoId), p_kunci: kunci, p_versi: versi },
    "Menerima pesanan",
  );
  return detailPesanan(tokoId, id);
}

export type MasukanPutusanPembatalan = {
  versi: number;
  keputusan: "tolak" | "jadwal_ulang" | "batalkan";
  alasan: string;
  tanggal_ambil?: string;
  jam_ambil?: string;
  pesan_persetujuan_id?: string;
  dana_diterima?: number;
  nominal_refund?: number;
};

export async function putuskanPembatalan(
  tokoId: string,
  id: string,
  masukan: MasukanPutusanPembatalan,
  kunci: string = kunciBaru(),
): Promise<PesananDetail> {
  await rpcV2(
    "putuskan_pembatalan_v2",
    {
      p_toko_id: tokoId,
      p_pesanan_id: id,
      p_aktor: aktorPenjual(tokoId),
      p_kunci: kunci,
      p_versi: masukan.versi,
      p_keputusan: masukan.keputusan,
      p_alasan: masukan.alasan,
      p_dana_diterima: masukan.keputusan === "batalkan" ? masukan.dana_diterima : null,
      p_nominal_refund: masukan.keputusan === "batalkan" ? masukan.nominal_refund : null,
      p_tanggal_ambil: masukan.keputusan === "jadwal_ulang" ? masukan.tanggal_ambil : null,
      p_jam_ambil: masukan.keputusan === "jadwal_ulang" ? masukan.jam_ambil : null,
      p_pesan_persetujuan_id:
        masukan.keputusan === "jadwal_ulang" ? masukan.pesan_persetujuan_id : null,
    },
    "Memutuskan pembatalan pesanan",
  );
  return detailPesanan(tokoId, id);
}

export async function tolakPesanan(
  tokoId: string,
  id: string,
  versi: number,
  alasan: string,
  kunci: string = kunciBaru(),
): Promise<PesananDetail> {
  await panggilPesanana("putuskan_pesanan_v2", tokoId, id, aktorPenjual(tokoId), kunci, versi, "tolak", alasan);
  return detailPesanan(tokoId, id);
}

export async function siapkanPesanan(
  tokoId: string,
  id: string,
  versi: number,
  kunci: string = kunciBaru(),
): Promise<PesananDetail> {
  await panggilPesanana("putuskan_pesanan_v2", tokoId, id, aktorPenjual(tokoId), kunci, versi, "siap");
  return detailPesanan(tokoId, id);
}

export async function selesaikanPesanan(
  tokoId: string,
  id: string,
  versi: number,
  kunci: string = kunciBaru(),
): Promise<PesananDetail> {
  await panggilPesanana("putuskan_pesanan_v2", tokoId, id, aktorPenjual(tokoId), kunci, versi, "selesai");
  return detailPesanan(tokoId, id);
}

export async function kirimUlangNota(
  tokoId: string, id: string, versi: number, terbitUlang: boolean, kunci: string,
): Promise<PesananDetail> {
  await rpcV2("antre_nota_v2", {
    p_toko_id: tokoId, p_pesanan_id: id, p_versi: versi, p_terbit_ulang: terbitUlang, p_kunci: kunci,
  }, "Mengantrekan nota");
  return detailPesanan(tokoId, id);
}

export async function kirimUlangInstruksi(
  tokoId: string, id: string, versi: number, kunci: string,
): Promise<PesananDetail> {
  const pesanan = await detailPesanan(tokoId, id);
  if ((pesanan.versi ?? 1) !== versi) throw new GalatApi("versi_berubah");
  const bayar = pesanan.pembayaran;
  if (
    pesanan.status !== "disetujui" ||
    !bayar ||
    bayar.metode !== "di_muka" ||
    !["belum_ditagih", "menunggu_bayar", "perlu_cek"].includes(bayar.status)
  ) {
    throw new GalatApi("status_tidak_sesuai");
  }
  const snap = bayar.tujuan_snapshot;
  const tujuan = {
    qris_url: typeof snap.qris_url === "string" ? snap.qris_url : null,
    rekening: typeof snap.rekening === "string" ? snap.rekening : "",
    nama_penerima: typeof snap.nama_penerima === "string" ? snap.nama_penerima : "",
  };
  const { isi, foto } = susunInstruksi(pesanan.kode, bayar.nominal, bayar.durasi_detik, tujuan);
  await kirimPesan({ pelangganId: pesanan.pelanggan.id, isi, fotoUrl: foto });
  await rpcV2(
    "catat_instruksi_v2",
    {
      p_toko_id: tokoId,
      p_pembayaran_id: bayar.id,
      p_aktor: aktorPenjual(tokoId),
      p_kunci: kunci,
      p_berhasil: true,
      p_terkirim_pada: new Date().toISOString(),
    },
    "Mencatat pengiriman instruksi",
  );
  return detailPesanan(tokoId, id);
}

export async function kaitkanBukti(
  tokoId: string,
  id: string,
  masukan: { versi: number; pesan_id: string; keputusan: "kaitkan" | "keluarkan"; alasan: string },
  kunci: string,
): Promise<PesananDetail> {
  await rpcV2(
    "kaitkan_bukti_v2",
    {
      p_toko_id: tokoId,
      p_pesanan_id: id,
      p_pesan_id: masukan.pesan_id,
      p_aktor: aktorPenjual(tokoId),
      p_kunci: kunci,
      p_versi: masukan.versi,
      p_keputusan: masukan.keputusan,
      p_alasan: masukan.alasan,
    },
    "Mengaitkan bukti pembayaran",
  );
  return detailPesanan(tokoId, id);
}

export async function periksaBukti(
  tokoId: string,
  id: string,
  masukan: { versi: number; bukti_id: string; keputusan: "terima" | "tolak"; alasan: string },
  kunci: string,
): Promise<PesananDetail> {
  await rpcV2(
    "periksa_bukti_v2",
    {
      p_toko_id: tokoId,
      p_pesanan_id: id,
      p_bukti_id: masukan.bukti_id,
      p_aktor: aktorPenjual(tokoId),
      p_kunci: kunci,
      p_versi: masukan.versi,
      p_keputusan: masukan.keputusan,
      p_alasan: masukan.alasan,
    },
    "Memeriksa bukti pembayaran",
  );
  return detailPesanan(tokoId, id);
}

export async function putuskanSengketa(
  tokoId: string,
  id: string,
  masukan: { versi: number; keputusan: "buka" | "tutup"; alasan: string },
  kunci: string,
): Promise<PesananDetail> {
  await rpcV2(
    "sengketa_dana_v2",
    {
      p_toko_id: tokoId,
      p_pesanan_id: id,
      p_aktor: aktorPenjual(tokoId),
      p_kunci: kunci,
      p_versi: masukan.versi,
      p_keputusan: masukan.keputusan,
      p_alasan: masukan.alasan,
    },
    "Memproses sengketa dana",
  );
  return detailPesanan(tokoId, id);
}

export async function ajukanRefund(
  tokoId: string,
  id: string,
  masukan: { versi: number; nominal: number; alasan: string; dana_diterima: number },
  kunci: string,
): Promise<PesananDetail> {
  await rpcV2(
    "catat_refund_v2",
    {
      p_toko_id: tokoId,
      p_pesanan_id: id,
      p_aktor: aktorPenjual(tokoId),
      p_kunci: kunci,
      p_versi: masukan.versi,
      p_aksi: "ajukan",
      p_nominal: masukan.nominal,
      p_alasan: masukan.alasan,
      p_dana_diterima: masukan.dana_diterima,
    },
    "Mengajukan refund",
  );
  return detailPesanan(tokoId, id);
}

export async function catatBuktiRefund(
  tokoId: string,
  id: string,
  refundId: string,
  masukan: { versi: number; transfer_pada: string; gambar: Gambar },
  kunci: string,
): Promise<PesananDetail> {
  const jalur = await simpanBuktiPrivat(tokoId, id, masukan.gambar);
  await rpcV2(
    "catat_refund_v2",
    {
      p_toko_id: tokoId,
      p_pesanan_id: id,
      p_aktor: aktorPenjual(tokoId),
      p_kunci: kunci,
      p_versi: masukan.versi,
      p_aksi: "catat",
      p_refund_id: refundId,
      p_transfer_pada: masukan.transfer_pada,
      p_foto: jalur,
    },
    "Mencatat bukti refund",
  );
  return detailPesanan(tokoId, id);
}

export async function batalkanRefund(
  tokoId: string,
  id: string,
  refundId: string,
  masukan: { versi: number; alasan: string },
  kunci: string,
): Promise<PesananDetail> {
  await rpcV2(
    "catat_refund_v2",
    {
      p_toko_id: tokoId,
      p_pesanan_id: id,
      p_aktor: aktorPenjual(tokoId),
      p_kunci: kunci,
      p_versi: masukan.versi,
      p_aksi: "batal",
      p_refund_id: refundId,
      p_alasan: masukan.alasan,
    },
    "Membatalkan kewajiban refund",
  );
  return detailPesanan(tokoId, id);
}

export async function kedaluwarsakanPesanan(tokoId: string, pesananId: string): Promise<boolean> {
  const hasil = await rpcV2<{ kedaluwarsa: boolean }>(
    "kedaluwarsakan_v2",
    {
      p_toko_id: tokoId,
      p_pesanan_id: pesananId,
      p_aktor: aktorSistem("kedaluwarsa"),
      p_kunci: kunciBaru(),
    },
    "Membatalkan pesanan telat bayar",
  );
  return hasil.kedaluwarsa;
}

export async function eskalasiBuktiMacet(): Promise<void> {
  await rpcV2("eskalasi_bukti_macet_v2", {}, "Meneruskan pemeriksaan bukti tertunda");
}

export async function batalkanYangTelatBayar(): Promise<void> {
  const db = dbServer();
  const lewat = hasilWajib<{ toko_id: string; pesanan_id: string }[]>(
    await db
      .from("pembayaran")
      .select("toko_id, pesanan_id")
      .eq("status", "menunggu_bayar")
      .order("kedaluwarsa_pada")
      .not("kedaluwarsa_pada", "is", null)
      .lt("kedaluwarsa_pada", new Date().toISOString())
      .limit(50),
    "Mencari pesanan telat bayar",
  );
  for (const { toko_id, pesanan_id } of lewat) {
    try {
      const batal = await kedaluwarsakanPesanan(toko_id, pesanan_id);
      if (batal) {
        await kirimKedaluwarsa(pesanan_id).catch((galat: unknown) =>
          console.error("Kabar batal otomatis gagal dikirim", galat),
        );
      }
    } catch (galat) {
      if (galat instanceof GalatApi && galat.code === "status_tidak_sesuai") continue;
      console.error("Kedaluwarsa gagal diproses", pesanan_id, galat);
    }
  }
}
