import type { Kasus, Pelanggan, Pengetahuan, Pesan, PesanPendamping, Produk, RevisiPesanan, Toko } from "@/lib/tipe";
import type { JejakBaru, Penyimpanan, PesananBerisi } from "../penyimpanan";

export type IsiMemori = {
  toko: Toko;
  pelanggan: Pelanggan[];
  produk: Produk[];
  pengetahuan: Pengetahuan[];
  pesan: Pesan[];
  pesanPendamping: PesanPendamping[];
  pesanan: PesananBerisi[];
  revisi: RevisiPesanan[];
  kasus: Kasus[];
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
    satuan: "",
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
    revisi: [],
    kasus: [],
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
    pesananPelanggan: async (id, batas) =>
      isi.pesanan
        .filter((p) => p.pelanggan_id === id)
        .slice(-batas)
        .reverse()
        .map((p) => {
          const r = isi.revisi.find((x) => x.pesanan_id === p.id && x.status === "diusulkan");
          return {
            ...p,
            revisiTerbuka: r
              ? { id: r.id, versi_dasar: r.versi_dasar, total: Number((r.rincian as { total?: unknown }).total ?? 0) }
              : null,
          };
        }),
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
    ajukanPesananLangsung: async ({ item, ...draf }, { totalDikonfirmasi, versi }) => {
      if (draf.total !== totalDikonfirmasi) throw new Error("harga_berubah");
      const lama = isi.pesanan.find((p) => p.pelanggan_id === draf.pelanggan_id && p.status === "draf");
      if (lama && (versi === null || (lama.versi ?? 1) !== versi)) throw new Error("versi_berubah");
      if (!lama && versi !== null) throw new Error("versi_wajib");
      const barisItem = (pesananId: string) => item.map((i) => ({ ...i, id: idBaru("item"), pesanan_id: pesananId }));
      const pesanan = lama ?? pesananContoh(draf);
      Object.assign(pesanan, draf, {
        item: barisItem(pesanan.id),
        status: "menunggu",
        versi: lama ? (lama.versi ?? 1) + 1 : (pesanan.versi ?? 1) + 1,
        diajukan_pada: new Date().toISOString(),
      });
      if (!lama) isi.pesanan.push(pesanan);
      return pesanan;
    },
    usulRevisi: async (pelangganId, pesananId, versi, item) => {
      const pesanan = wajib(
        isi.pesanan.find((p) => p.id === pesananId && p.pelanggan_id === pelangganId),
        "Pesanan",
      );
      if (pesanan.status !== "menunggu") throw new Error("status_tidak_sesuai");
      if ((pesanan.versi ?? 1) !== versi) throw new Error("versi_berubah");
      if (isi.revisi.some((r) => r.pesanan_id === pesananId && r.status === "diusulkan")) {
        throw new Error("revisi_tertunda");
      }
      let total = pesanan.ongkir;
      const rincianItem = item.map((i) => {
        const produk = wajib(isi.produk.find((p) => p.id === i.produk_id && p.toko_id === pesanan.toko_id), "Produk");
        total += produk.harga * i.jumlah;
        return {
          produk_id: i.produk_id,
          jumlah: i.jumlah,
          detail: i.detail,
          nama_produk: produk.nama,
          harga_satuan: produk.harga,
          cara_jual: produk.cara_jual,
        };
      });
      const revisi: RevisiPesanan = {
        id: idBaru("revisi"),
        toko_id: pesanan.toko_id,
        pesanan_id: pesananId,
        versi_dasar: versi + 1,
        rincian: { item: rincianItem, total, ongkir: pesanan.ongkir },
        status: "diusulkan",
        dikonfirmasi_pada: null,
        dibuat_pada: new Date().toISOString(),
      };
      isi.revisi.push(revisi);
      pesanan.versi = versi + 1;
      return { revisi_id: revisi.id, versi: revisi.versi_dasar, total, status: "diusulkan" };
    },
    jawabRevisi: async (pelangganId, revisiId, versi, keputusan) => {
      const revisi = wajib(isi.revisi.find((r) => r.id === revisiId), "Revisi");
      const pesanan = wajib(
        isi.pesanan.find((p) => p.id === revisi.pesanan_id && p.pelanggan_id === pelangganId),
        "Pesanan",
      );
      if (revisi.status !== "diusulkan" || revisi.versi_dasar !== versi) throw new Error("versi_berubah");
      if (keputusan === "terima") {
        const item = revisi.rincian.item as {
          produk_id: string;
          jumlah: number;
          detail: Record<string, string>;
          nama_produk: string;
          harga_satuan: number;
          cara_jual: "siap" | "preorder";
        }[];
        pesanan.item = item.map((i) => ({ ...i, id: idBaru("item"), pesanan_id: pesanan.id }));
        pesanan.total = Number(revisi.rincian.total);
        pesanan.versi = versi + 1;
        revisi.status = "diterapkan";
        revisi.dikonfirmasi_pada = new Date().toISOString();
        return { revisi_id: revisi.id, versi: pesanan.versi, total: pesanan.total, status: "diterapkan" };
      }
      revisi.status = "gugur";
      return { revisi_id: revisi.id, versi, total: pesanan.total, status: "gugur" };
    },
    batalkanPesanan: async (pelangganId, pesananId, versi) => {
      const pesanan = wajib(
        isi.pesanan.find((p) => p.id === pesananId && p.pelanggan_id === pelangganId),
        "Pesanan",
      );
      if ((pesanan.versi ?? 1) !== versi) throw new Error("versi_berubah");
      if (pesanan.status === "dibatalkan") {
        return { id: pesanan.id, kode: pesanan.kode, status: pesanan.status, versi, langsung: true, kasus: false };
      }
      if (pesanan.status === "selesai" || pesanan.status === "ditolak") throw new Error("status_tidak_sesuai");
      const langsung =
        pesanan.status === "draf" ||
        (pesanan.status === "menunggu" && pesanan.bukti.length === 0) ||
        (pesanan.status === "disetujui" &&
          pesanan.pembayaran?.metode === "di_muka" &&
          ["belum_ditagih", "menunggu_bayar", "kedaluwarsa"].includes(pesanan.pembayaran.status) &&
          pesanan.bukti.length === 0);
      if (langsung) {
        const awal = pesanan.status;
        pesanan.status = "dibatalkan";
        pesanan.alasan_batal = "pembatalan_pembeli";
        pesanan.dibatalkan_pada = new Date().toISOString();
        pesanan.versi = versi + 1;
        if (pesanan.pembayaran) pesanan.pembayaran.status = "dibatalkan";
        for (const r of isi.revisi) {
          if (r.pesanan_id === pesananId && r.status === "diusulkan") r.status = "gugur";
        }
        void awal;
        return { id: pesanan.id, kode: pesanan.kode, status: pesanan.status, versi: pesanan.versi, langsung: true, kasus: false };
      }
      let kasus = isi.kasus.find((k) => k.pesanan_id === pesananId && k.jenis === "pembatalan" && k.status === "terbuka");
      if (!kasus) {
        kasus = {
          id: idBaru("kasus"),
          toko_id: pesanan.toko_id,
          pesanan_id: pesananId,
          jenis: "pembatalan",
          status: "terbuka",
          alasan: "permintaan_pembeli",
          dana_diterima: null,
          dibuat_pada: new Date().toISOString(),
          ditutup_pada: null,
        };
        isi.kasus.push(kasus);
        pesanan.versi = versi + 1;
      }
      return { id: pesanan.id, kode: pesanan.kode, status: pesanan.status, versi: pesanan.versi ?? versi, langsung: false, kasus: true, kasus_id: kasus.id };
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
