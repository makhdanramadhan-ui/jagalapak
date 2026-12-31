export type KunciLangkah = "nama" | "produk" | "foto" | "jadwal" | "bayar" | "aturan" | "coba";
export type CaraJual = "siap" | "preorder";
export type Kanal = "whatsapp" | "instagram" | "web" | "uji";
export type CaraBayar = "di_muka" | "saat_ambil";
export type CaraTerima = "ambil" | "antar";
export type StatusBukti = "cocok" | "tidak_cocok" | "belum_dicek";
export type StatusPesanan = "draf" | "menunggu" | "disetujui" | "ditolak" | "dibatalkan" | "selesai";

export type Toko = {
  id: string;
  pemilik_id: string;
  nama: string | null;
  slug: string | null;
  deskripsi: string;
  alamat: string;
  jam_buka: string;
  gaya_bahasa: "santai" | "sopan";
  warna: "cokelat" | "merah" | "hijau" | "biru";
  minimal_hari_pesan: number | null;
  kapasitas_harian: number | null;
  status: "persiapan" | "aktif";
  langkah_dilewati: KunciLangkah[];
  wa_phone_number_id: string | null;
  nomor_whatsapp: string | null;
  ig_account_id: string | null;
  cara_bayar: CaraBayar | null;
  qris_url: string | null;
  rekening: string;
  nama_penerima: string;
  ongkir: number | null;
  wilayah_antar: string;
};

export type Pengetahuan = {
  id: string;
  toko_id: string;
  topik: string;
  isi: string;
};

export type Produk = {
  id: string;
  toko_id: string;
  nama: string;
  deskripsi: string;
  harga: number;
  cara_jual: CaraJual;
  stok: number;
  detail_wajib: string[];
  foto_url: string | null;
  aktif: boolean;
};

export type Pelanggan = {
  id: string;
  toko_id: string;
  kanal: Kanal;
  id_kanal: string;
  nama: string | null;
  perlu_dibalas: boolean;
};

export type Pesan = {
  id: string;
  pelanggan_id: string;
  arah: "masuk" | "keluar";
  isi: string;
  wa_message_id: string | null;
  status_kirim: "diterima" | "terkirim" | "gagal";
  dibuat_pada: string;
  foto_url: string | null;
};

export type Pesanan = {
  id: string;
  toko_id: string;
  kode: string;
  pelanggan_id: string;
  status: StatusPesanan;
  tanggal_ambil: string;
  jam_ambil: string | null;
  cara_terima: CaraTerima;
  alamat_antar: string | null;
  ongkir: number;
  diajukan_pada: string | null;
  total: number;
  catatan: string | null;
  alasan_tolak: string | null;
  token_nota: string;
  nota_terkirim: boolean;
  dibuat_pada: string;
  diputuskan_pada: string | null;
};

export type BuktiBayar = {
  id: string;
  toko_id: string;
  pelanggan_id: string;
  pesanan_id: string;
  status: StatusBukti;
  foto: string;
  sidik: string;
  nomor_referensi: string | null;
  temuan: string[];
  dibuat_pada: string;
};

export type PesananItem = {
  id: string;
  pesanan_id: string;
  produk_id: string;
  nama_produk: string;
  harga_satuan: number;
  cara_jual: CaraJual;
  jumlah: number;
  detail: Record<string, string>;
};

export type TanggalTutup = {
  toko_id: string;
  tanggal: string;
  alasan: string | null;
};

export type PesanPendamping = {
  id: string;
  toko_id: string;
  dari: "penjual" | "agen";
  isi: string;
  pilihan: string[];
  tersimpan: string[];
  dibuat_pada: string;
};

export type JejakAgen = {
  id: string;
  toko_id: string;
  agen: "toko" | "pendamping";
  pelanggan_id: string | null;
  pesanan_id: string | null;
  alat: string;
  masukan: unknown;
  hasil: unknown;
  durasi_ms: number;
  dibuat_pada: string;
};

export type Kemajuan = {
  langkah: { kunci: KunciLangkah; selesai: boolean; dilewati: boolean }[];
  berikutnya: KunciLangkah | null;
  siap_dibuka: boolean;
};

export type Kejadian = "pesanan_baru" | "bukti_masuk" | "perlu_dibalas";
export type HasilAgen = { balasan: string | null; pesananId?: string; fotoUrl?: string; kejadian?: Kejadian };
export type HasilPendamping = { balasan: string; pilihan: string[]; tersimpan: string[] };

export type Pendampingan = { pesan: PesanPendamping[]; kemajuan: Kemajuan };

export type Katalog = {
  toko: Pick<Toko, "nama" | "slug" | "deskripsi" | "alamat" | "jam_buka" | "warna" | "nomor_whatsapp">;
  produk: Produk[];
};

export type PesananRingkas = Pesanan & {
  pelanggan: Pick<Pelanggan, "id" | "nama" | "kanal">;
  jumlah_item: number;
  bukti: Pick<BuktiBayar, "status">[];
};

export type PesananTerjadwal = Pick<
  Pesanan,
  "id" | "kode" | "status" | "tanggal_ambil" | "jam_ambil" | "cara_terima" | "alamat_antar" | "catatan"
> & {
  pelanggan: Pick<Pelanggan, "nama">;
  item: Pick<PesananItem, "nama_produk" | "jumlah" | "detail">[];
};

export type PesananDetail = Pesanan & {
  pelanggan: Pelanggan;
  item: PesananItem[];
  bukti: (Pick<BuktiBayar, "id" | "status" | "temuan" | "dibuat_pada"> & { foto_url: string | null })[];
  pesan: Pesan[];
  jejak: JejakAgen[];
};

export type Percakapan = { pelanggan: Pelanggan; pesan: Pesan[] };

export type Ringkasan = {
  total_penjualan: number;
  jumlah_pesanan: number;
  harian: { tanggal: string; total: number; jumlah_pesanan: number }[];
  terlaris: { produk_id: string; nama_produk: string; jumlah: number }[];
};
