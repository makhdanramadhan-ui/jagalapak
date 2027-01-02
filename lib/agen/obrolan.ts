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
    isi: 'Oke Kak, kita atur ulang daftar kuenya ya. Kue apa yang mau dijual dan berapa harganya? Contohnya "Brownies 55rb".',
    pilihan: [],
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
    isi: "Oke Kak, kita atur ulang warna toko dan link bot Telegram. Mau pilih warna apa untuk tampilan toko? Boleh warna apa saja atau kode hex seperti #7c3aed.",
    pilihan: ["Cokelat", "Merah", "Hijau", "Biru", "Ungu", "Pink"],
  },
};

export async function mundurLangkah(
  penyimpanan: Penyimpanan,
  tokoId: string,
  langkah: KunciLangkah,
): Promise<Pendampingan> {
  const toko = await penyimpanan.ambilToko(tokoId);
  if (toko.status === "aktif") {
    throw new GalatAlat("status_tidak_sesuai", "Toko yang sudah buka bisa diubah langsung di menu Toko.");
  }
  const dilewati = toko.langkah_dilewati.filter((l) => l !== langkah);

  if (langkah === "nama") {
    await penyimpanan.ubahToko(tokoId, { nama: null, slug: null, langkah_dilewati: dilewati });
  } else if (langkah === "produk") {
    const produk = await penyimpanan.produkAktif(tokoId);
    await Promise.all(produk.map((p) => penyimpanan.nonaktifkanProduk(tokoId, p.id)));
    await penyimpanan.ubahToko(tokoId, { langkah_dilewati: dilewati });
  } else if (langkah === "foto") {
    await penyimpanan.ubahToko(tokoId, { langkah_dilewati: dilewati });
  } else if (langkah === "jadwal") {
    await penyimpanan.ubahToko(tokoId, {
      jam_buka: "",
      minimal_hari_pesan: null,
      kapasitas_harian: null,
      langkah_dilewati: dilewati,
    });
  } else if (langkah === "bayar") {
    await penyimpanan.ubahToko(tokoId, {
      cara_bayar: null,
      qris_url: null,
      rekening: "",
      nama_penerima: "",
      langkah_dilewati: dilewati,
    });
  } else if (langkah === "aturan") {
    const pengetahuan = await penyimpanan.daftarPengetahuan(tokoId);
    await Promise.all(pengetahuan.map((p) => penyimpanan.hapusPengetahuan(tokoId, p.id)));
    await penyimpanan.ubahToko(tokoId, { ongkir: null, wilayah_antar: "", langkah_dilewati: dilewati });
  } else if (langkah === "coba") {
    await penyimpanan.ubahToko(tokoId, { langkah_dilewati: dilewati });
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
  { tokoId, pesan }: { tokoId: string; pesan: string },
): Promise<Pendampingan> {
  const { penyimpanan } = kebutuhan;
  if (!(await penyimpanan.pakaiKuota(`pendamping:${tokoId}`, BATAS_PESAN_PER_MENIT, SATU_MENIT_DETIK))) {
    throw new TerlaluSering();
  }
  await penyimpanan.simpanPesanPendamping({ toko_id: tokoId, dari: "penjual", isi: pesan, pilihan: [], tersimpan: [] });
  const { status } = await penyimpanan.ambilToko(tokoId);
  const jawab = status === "aktif" ? bantuOwner : dampingiPenjual;
  const { balasan, pilihan, tersimpan } = await jawab(kebutuhan, { tokoId, pesan });
  await penyimpanan.simpanPesanPendamping({ toko_id: tokoId, dari: "agen", isi: balasan, pilihan, tersimpan });
  return bacaObrolan(penyimpanan, tokoId);
}
