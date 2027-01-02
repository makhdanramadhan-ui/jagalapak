import type { KunciLangkah, Pendampingan, PesanPendamping } from "@/lib/tipe";
import { bantuOwner, PILIHAN_ASISTEN, SAPAAN_ASISTEN } from "./agen-asisten";
import { dampingiPenjual, SAPAAN, sesiTerbaru } from "./agen-pendamping";
import type { KebutuhanAgen } from "./agen-toko";
import { ambilKemajuan } from "./alat-pendamping";
import { GalatAlat } from "./galat";
import type { Kantor } from "./kantor";
import type { Penyimpanan } from "./penyimpanan";

export const BATAS_PANJANG_PESAN = 1000;
const BATAS_TAMPIL = 200;
const BATAS_PESAN_PER_MENIT = 10;
const SATU_MENIT_DETIK = 60;

export class TerlaluSering extends Error {
  constructor() {
    super("Pelan-pelan saja. Tunggu sebentar, lalu kirim lagi.");
    this.name = "TerlaluSering";
  }
}

function pesanSapaan(tokoId: string, sudahBuka: boolean, sebelum: PesanPendamping | undefined): PesanPendamping {
  return {
    id: tokoId,
    toko_id: tokoId,
    dari: "agen",
    isi: sudahBuka ? SAPAAN_ASISTEN : SAPAAN,
    pilihan: sudahBuka ? PILIHAN_ASISTEN : [],
    tersimpan: [],
    dibuat_pada: sebelum?.dibuat_pada ?? new Date().toISOString(),
  };
}

export async function bacaObrolan(penyimpanan: Penyimpanan, tokoId: string): Promise<Pendampingan> {
  const [toko, riwayatMentah, kemajuan] = await Promise.all([
    penyimpanan.ambilToko(tokoId),
    penyimpanan.riwayatPendamping(tokoId, BATAS_TAMPIL),
    ambilKemajuan(penyimpanan, tokoId),
  ]);
  const riwayat = toko.status === "aktif" ? riwayatMentah : sesiTerbaru(riwayatMentah);
  const pesan = riwayat.length < BATAS_TAMPIL ? [pesanSapaan(tokoId, toko.status === "aktif", riwayat[0]), ...riwayat] : riwayat;
  return { pesan, kemajuan };
}

const PEMBUKA_LANGKAH: Record<KunciLangkah, { isi: string; pilihan: string[] }> = {
  nama: {
    isi: 'Oke Kak, kita ulang langkah nama toko ya. Nama usahanya apa? Contohnya "Kue Bunda".',
    pilihan: [],
  },
  produk: {
    isi: 'Oke Kak, kita atur ulang website katalog dan daftar kuenya ya. Mau ubah warna tampilan katalog (bebas warna atau kode hex seperti #7c3aed) atau tambah/ubah kue?',
    pilihan: ["Cokelat", "Merah", "Ungu", "Pink"],
  },
  foto: {
    isi: "Oke Kak, kita kembali ke langkah foto kue. Silakan tekan tombol kamera di bawah untuk memasang foto, atau lewati dulu.",
    pilihan: ["Lewati dulu", "Tambah kue lain"],
  },
  jadwal: {
    isi: "Oke Kak, kita atur ulang jadwal tokonya. Toko Kakak buka hari apa saja?",
    pilihan: ["Setiap hari", "Senin-Sabtu", "Senin-Jumat"],
  },
  bayar: {
    isi: "Oke Kak, kita atur ulang pembayarannya. Pembeli bayar di muka sebelum kue dibuat, atau bayar saat kue diambil?",
    pilihan: ["Bayar di muka", "Bayar saat diambil", "Lewati dulu"],
  },
  aturan: {
    isi: "Oke Kak, kita atur ulang pengantaran dan aturannya. Pesanan nanti diambil sendiri atau bisa diantar?",
    pilihan: ["Diambil sendiri", "Bisa diantar", "Lewati dulu"],
  },
  coba: {
    isi: 'Oke Kak, silakan tekan tombol "Coba jadi pembeli" di bawah untuk tes chat dengan agen AI toko, atau "Salin link Telegram (bio IG)" untuk dipasang di bio media sosial.',
    pilihan: ["Lewati dulu", "Nanti saya coba"],
  },
};

export async function mundurLangkah(
  penyimpanan: Penyimpanan,
  tokoId: string,
  langkah: KunciLangkah,
): Promise<Pendampingan> {
  const [toko, kemajuan] = await Promise.all([penyimpanan.ambilToko(tokoId), ambilKemajuan(penyimpanan, tokoId)]);
  if (toko.status === "aktif") {
    throw new GalatAlat("status_tidak_sesuai", "Toko yang sudah buka bisa diubah langsung di menu Toko.");
  }
  const urutan = kemajuan.langkah.map((l) => l.kunci);
  const batas = kemajuan.berikutnya ? urutan.indexOf(kemajuan.berikutnya) : urutan.length - 1;
  const tujuan = urutan.indexOf(langkah);
  if (tujuan < 0 || tujuan > batas) {
    throw new GalatAlat("masukan_tidak_valid", "Selesaikan langkah sebelumnya dulu sebelum ke langkah itu.");
  }

  const pembuka = PEMBUKA_LANGKAH[langkah];
  await penyimpanan.simpanPesanPendamping({
    toko_id: tokoId,
    dari: "agen",
    isi: pembuka.isi,
    pilihan: pembuka.pilihan,
    tersimpan: [],
  });
  return bacaObrolan(penyimpanan, tokoId);
}

export async function ulangObrolan(penyimpanan: Penyimpanan, tokoId: string): Promise<Pendampingan> {
  const toko = await penyimpanan.ambilToko(tokoId);
  if (toko.status === "aktif") {
    throw new GalatAlat("status_tidak_sesuai", "Toko yang sudah buka tidak bisa diulang dari awal.");
  }
  const [produk, pengetahuan] = await Promise.all([
    penyimpanan.produkAktif(tokoId),
    penyimpanan.daftarPengetahuan(tokoId),
  ]);
  await Promise.all([
    ...produk.map((p) => penyimpanan.nonaktifkanProduk(tokoId, p.id)),
    ...pengetahuan.map((p) => penyimpanan.hapusPengetahuan(tokoId, p.id)),
  ]);
  await penyimpanan.ubahToko(tokoId, {
    nama: null,
    slug: null,
    deskripsi: "",
    alamat: "",
    jam_buka: "",
    warna: "cokelat",
    minimal_hari_pesan: null,
    kapasitas_harian: null,
    cara_bayar: null,
    qris_url: null,
    rekening: "",
    nama_penerima: "",
    ongkir: null,
    wilayah_antar: "",
    langkah_dilewati: [],
  });
  await penyimpanan.simpanPesanPendamping({ toko_id: tokoId, dari: "agen", isi: SAPAAN, pilihan: [], tersimpan: [] });
  return bacaObrolan(penyimpanan, tokoId);
}

export async function kirimObrolan(
  kebutuhan: KebutuhanAgen & { kantor: Kantor },
  { tokoId, pesan, fokusLangkah }: { tokoId: string; pesan: string; fokusLangkah?: KunciLangkah | null },
): Promise<Pendampingan> {
  const { penyimpanan } = kebutuhan;
  if (!(await penyimpanan.pakaiKuota(`pendamping:${tokoId}`, BATAS_PESAN_PER_MENIT, SATU_MENIT_DETIK))) {
    throw new TerlaluSering();
  }
  await penyimpanan.simpanPesanPendamping({ toko_id: tokoId, dari: "penjual", isi: pesan, pilihan: [], tersimpan: [] });
  const { status } = await penyimpanan.ambilToko(tokoId);
  const { balasan, pilihan, tersimpan } =
    status === "aktif"
      ? await bantuOwner(kebutuhan, { tokoId, pesan })
      : await dampingiPenjual(kebutuhan, { tokoId, pesan, fokusLangkah });
  await penyimpanan.simpanPesanPendamping({
    toko_id: tokoId,
    dari: "agen",
    isi: balasan,
    pilihan: pilihan.slice(0, 4),
    tersimpan,
  });
  return bacaObrolan(penyimpanan, tokoId);
}
