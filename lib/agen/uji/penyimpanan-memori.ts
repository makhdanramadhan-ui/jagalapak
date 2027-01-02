import type { Pelanggan, Pengetahuan, Pesan, PesanPendamping, Produk, Toko } from "@/lib/tipe";
import type { JejakBaru, Penyimpanan, PesananBerisi } from "../penyimpanan";

export type IsiMemori = {
  toko: Toko;
  pelanggan: Pelanggan[];
  produk: Produk[];
  pengetahuan: Pengetahuan[];
  pesan: Pesan[];
  pesanPendamping: PesanPendamping[];
  pesanan: PesananBerisi[];
  tanggalTutup: string[];
  slugLain: string[];
  jejak: JejakBaru[];
  kuota: Record<string, number>;
};

let nomor = 0;
export const idBaru = (awalan: string) => `${awalan}-${(nomor += 1)}`;

export function tokoContoh(ubah: Partial<Toko> = {}): Toko {
  return {
    id: "toko-a",
    pemilik_id: "akun-a",
    nama: "Dapur Rani",
    slug: "dapur-rani",
    deskripsi: "Kue rumahan",
    alamat: "Jalan Melati 5, Bogor",
    jam_buka: "Senin-Sabtu, 08.00-17.00",
    gaya_bahasa: "santai",
    warna: "cokelat",
    minimal_hari_pesan: 2,
    kapasitas_harian: 2,
    status: "aktif",
    langkah_dilewati: [],
    wa_phone_number_id: null,
    nomor_whatsapp: null,
    ig_account_id: null,
    cara_bayar: null,
    qris_url: null,
    rekening: "",
    nama_penerima: "",
    ongkir: null,
    wilayah_antar: "",
    ...ubah,
  };
}

export function produkContoh(ubah: Partial<Produk> = {}): Produk {
  return {
    id: idBaru("produk"),
    toko_id: "toko-a",
    nama: "Brownies",
    deskripsi: "",
    harga: 50_000,
    cara_jual: "siap",
    stok: 5,
    detail_wajib: [],
    foto_url: null,
    aktif: true,
    ...ubah,
  };
}

export function pelangganContoh(ubah: Partial<Pelanggan> = {}): Pelanggan {
  return {
    id: "pelanggan-a",
    toko_id: "toko-a",
    kanal: "web",
    id_kanal: "sesi-a",
    nama: null,
    perlu_dibalas: false,
    ...ubah,
  };
}

export function pesananContoh(ubah: Partial<PesananBerisi> = {}): PesananBerisi {
  const id = idBaru("pesanan");
  return {
    id,
    toko_id: "toko-a",
    kode: `JL-${id}`,
    pelanggan_id: "pelanggan-a",
    status: "draf",
    tanggal_ambil: "2027-01-09",
    jam_ambil: "10:00",
    cara_terima: "ambil",
    alamat_antar: null,
    ongkir: 0,
    diajukan_pada: null,
    total: 50_000,
    catatan: null,
    alasan_tolak: null,
    token_nota: id,
    nota_terkirim: false,
    dibuat_pada: new Date().toISOString(),
    diputuskan_pada: null,
    item: [],
    bukti: [],
    ...ubah,
  };
}

export function pesanContoh(ubah: Partial<Pesan> = {}): Pesan {
  return {
    id: idBaru("pesan"),
    pelanggan_id: "pelanggan-a",
    arah: "masuk",
    isi: "halo",
    wa_message_id: null,
    status_kirim: "diterima",
    dibuat_pada: "2027-01-04T03:00:00.000Z",
    foto_url: null,
    ...ubah,
  };
}

export function isiMemori(ubah: Partial<IsiMemori> = {}): IsiMemori {
  return {
    toko: tokoContoh(),
    pelanggan: [pelangganContoh()],
    produk: [],
    pengetahuan: [],
    pesan: [],
    pesanPendamping: [],
    pesanan: [],
    tanggalTutup: [],
    slugLain: [],
    jejak: [],
    kuota: {},
    ...ubah,
  };
}

function wajib<T>(nilai: T | undefined, apa: string): T {
  if (nilai === undefined) throw new Error(`${apa} tidak ditemukan`);
  return nilai;
}

export function penyimpananMemori(isi: IsiMemori): Penyimpanan {
  const kanal = (id: string) => isi.pelanggan.find((p) => p.id === id)?.kanal;

  return {
    ambilToko: async () => ({ ...isi.toko }),
    ambilPelanggan: async (id) => wajib(isi.pelanggan.find((p) => p.id === id), "Pelanggan"),
    produkAktif: async (tokoId) => isi.produk.filter((p) => p.toko_id === tokoId && p.aktif),
    daftarPengetahuan: async () => isi.pengetahuan,
    jadwal: async (_, dari, sampai) => {
      const terisi: Record<string, number> = {};
      for (const p of isi.pesanan) {
        const dihitung =
          ["menunggu", "disetujui", "diproses", "siap_diambil", "siap_dikirim", "selesai"].includes(p.status) &&
          kanal(p.pelanggan_id) !== "uji" &&
          p.item.some((i) => i.cara_jual === "preorder") &&
          p.tanggal_ambil >= dari &&
          p.tanggal_ambil <= sampai;
        if (dihitung) terisi[p.tanggal_ambil] = (terisi[p.tanggal_ambil] ?? 0) + 1;
      }
      return { tutup: isi.tanggalTutup, terisi };
    },
    riwayatPelanggan: async (id, batas) => isi.pesan.filter((p) => p.pelanggan_id === id).slice(-batas),
    hitungPesanMasuk: async (id, sejak) =>
      isi.pesan.filter((p) => p.pelanggan_id === id && p.arah === "masuk" && p.dibuat_pada >= sejak).length,
    pesananPelanggan: async (id, batas) => isi.pesanan.filter((p) => p.pelanggan_id === id).slice(-batas).reverse(),
    simpanDraf: async ({ item, ...draf }) => {
      const barisItem = (pesananId: string) => item.map((i) => ({ ...i, id: idBaru("item"), pesanan_id: pesananId }));
      const lama = isi.pesanan.find((p) => p.pelanggan_id === draf.pelanggan_id && p.status === "draf");
      if (lama) return Object.assign(lama, draf, { item: barisItem(lama.id) });
      const baru = pesananContoh(draf);
      baru.item = barisItem(baru.id);
      isi.pesanan.push(baru);
      return baru;
    },
    ajukanPesanan: async (id, versi) => {
      const pesanan = wajib(isi.pesanan.find((p) => p.id === id), "Pesanan");
      if (pesanan.status !== "draf") throw new Error("status_tidak_sesuai");
      if ((pesanan.versi ?? 1) !== versi) throw new Error("versi_berubah");
      pesanan.status = "menunggu";
      pesanan.versi = (pesanan.versi ?? 1) + 1;
      pesanan.diajukan_pada = new Date().toISOString();
      return pesanan;
    },
    tandaiPerluDibalas: async (id) => {
      wajib(isi.pelanggan.find((p) => p.id === id), "Pelanggan").perlu_dibalas = true;
    },
    riwayatPendamping: async (_, batas) => isi.pesanPendamping.slice(-batas),
    simpanPesanPendamping: async (pesan) => {
      isi.pesanPendamping.push({ ...pesan, id: idBaru("pesan"), dibuat_pada: new Date().toISOString() });
    },
    pakaiKuota: async (kunci, batas) => {
      const terpakai = (isi.kuota[kunci] ?? 0) + 1;
      if (terpakai > batas) return false;
      isi.kuota[kunci] = terpakai;
      return true;
    },
    adaPesananUji: async () => isi.pesanan.some((p) => kanal(p.pelanggan_id) === "uji" && p.status === "menunggu"),
    slugTerpakai: async (slug) => isi.slugLain.includes(slug),
    ubahToko: async (_, perubahan) => Object.assign(isi.toko, perubahan),
    simpanProduk: async (tokoId, id, data) => {
      const lama = isi.produk.find((p) => p.id === id);
      if (lama) return Object.assign(lama, data);
      const baru = produkContoh({ ...data, toko_id: tokoId });
      isi.produk.push(baru);
      return baru;
    },
    nonaktifkanProduk: async (_, id) => {
      wajib(isi.produk.find((p) => p.id === id), "Produk").aktif = false;
    },
    simpanPengetahuan: async (tokoId, topik, teks) => {
      const lama = isi.pengetahuan.find((p) => p.topik === topik);
      if (lama) return Object.assign(lama, { isi: teks });
      const baru = { id: idBaru("pengetahuan"), toko_id: tokoId, topik, isi: teks };
      isi.pengetahuan.push(baru);
      return baru;
    },
    hapusPengetahuan: async (_, id) => {
      const idx = isi.pengetahuan.findIndex((p) => p.id === id);
      if (idx >= 0) isi.pengetahuan.splice(idx, 1);
    },
    catatJejak: async (jejak) => {
      isi.jejak.push(jejak);
    },
  };
}
