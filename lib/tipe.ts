export type KunciLangkah = "nama" | "produk" | "foto" | "jadwal" | "bayar" | "aturan" | "coba";
export type CaraJual = "siap" | "preorder";
export type Kanal = "whatsapp" | "instagram" | "telegram" | "web" | "uji";
export type CaraBayar = "di_muka" | "saat_ambil";
export type CaraTerima = "ambil" | "antar";
export type StatusBukti = "cocok" | "tidak_cocok" | "belum_dicek";
export type StatusPesanan =
  | "draf"
  | "menunggu"
  | "disetujui"
  | "diproses"
  | "siap_diambil"
  | "siap_dikirim"
  | "selesai"
  | "ditolak"
  | "dibatalkan";
export type StatusPembayaran =
  | "belum_ditagih"
  | "menunggu_bayar"
  | "memeriksa"
  | "perlu_cek"
  | "bukti_cocok"
  | "saat_serah"
  | "lunas"
  | "kedaluwarsa"
  | "dibatalkan";
export type ModePercakapan = "ai" | "menunggu_penjual" | "manual";
export type KategoriNotifikasi = "pesanan" | "percakapan" | "pembayaran" | "refund";
export type KasusPesanan = "pembatalan" | "sengketa_dana" | "bukti_telat" | "stok" | "jadwal" | "bukti_ambigu";

export type Toko = {
  id: string;
  pemilik_id: string;
  nama: string | null;
  slug: string | null;
  deskripsi: string;
  alamat: string;
  jam_buka: string;
  buka_pukul?: string | null;
  tutup_pukul?: string | null;
  hari_buka?: number[];
  gaya_bahasa: "santai" | "sopan";
  gaya?: "klasik" | "galeri" | "ringkas";
  warna: string;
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
  logo_url?: string | null;
  foto_sampul?: string | null;
  preferensi_push?: Partial<Record<KategoriNotifikasi, boolean>>;
  ongkir_per_km?: boolean;
  jarak_antar_maks_km?: number | null;
  lokasi_lat?: number | null;
  lokasi_lng?: number | null;
  batas_batal_menit?: number | null;
};

export type AkunPembeli = {
  user_id: string;
  email: string;
  nama: string;
  username: string;
  telegram_chat_id: string | null;
  dibuat_pada: string;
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
  satuan: string;
  cara_jual: CaraJual;
  stok: number;
  stok_ditahan?: number;
  stok_tersedia?: number;
  detail_wajib: string[];
  foto_url: string | null;
  aktif: boolean;
  urutan?: number;
};

export type TokoPenjual = Omit<Toko, "pemilik_id" | "wa_phone_number_id" | "nomor_whatsapp" | "ig_account_id"> & {
  instagram_terhubung: boolean;
  kemajuan: Kemajuan;
};

export type Pelanggan = {
  id: string;
  toko_id: string;
  kanal: Kanal;
  id_kanal: string;
  user_id?: string | null;
  nama: string | null;
  perlu_dibalas: boolean;
  terakhir_pesan?: string | null;
  mode_percakapan?: ModePercakapan;
  manual_sampai?: string | null;
  balasan_penjual_pada?: string | null;
};

export type Pesan = {
  id: string;
  pelanggan_id: string;
  toko_id?: string;
  arah: "masuk" | "keluar";
  isi: string;
  wa_message_id: string | null;
  id_pesan_kanal?: string | null;
  waktu_kanal?: string | null;
  diterima_pada?: string;
  akun_kanal?: string | null;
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
  versi?: number;
  perlu_rekonsiliasi?: boolean;
  tanggal_ambil: string;
  jam_ambil: string | null;
  cara_terima: CaraTerima;
  alamat_antar: string | null;
  ongkir: number;
  diajukan_pada: string | null;
  selesai_pada?: string | null;
  dibatalkan_pada?: string | null;
  alasan_batal?: string | null;
  total: number;
  catatan: string | null;
  alasan_tolak: string | null;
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
  foto: string | null;
  sidik: string;
  nomor_referensi: string | null;
  temuan: string[];
  dibuat_pada: string;
  pesan_id?: string | null;
  dikirim_pada?: string | null;
  diterima_pada?: string | null;
  dinilai_pada?: string | null;
  tepat_waktu?: boolean | null;
  nomor_percobaan?: number | null;
  dihapus_pada?: string | null;
};

export type Pembayaran = {
  id: string;
  toko_id: string;
  pesanan_id: string;
  metode: CaraBayar;
  status: StatusPembayaran;
  nominal: number;
  dana_diterima: number | null;
  tujuan_snapshot: Record<string, unknown>;
  durasi_detik: number;
  instruksi_terkirim_pada: string | null;
  kedaluwarsa_pada: string | null;
  lunas_pada: string | null;
  dibuat_pada: string;
  diperbarui_pada: string;
  percobaan?: number;
};

export type Kasus = {
  id: string;
  toko_id: string;
  pesanan_id: string;
  jenis: KasusPesanan;
  status: "terbuka" | "ditutup";
  alasan: string;
  dana_diterima: number | null;
  dibuat_pada: string;
  ditutup_pada: string | null;
};

export type Refund = {
  id: string;
  toko_id: string;
  pesanan_id: string;
  nominal: number;
  alasan: string;
  status: "menunggu_bukti" | "tercatat" | "dibatalkan";
  dibuat_pada: string;
  transfer_pada: string | null;
  foto: string | null;
  dihapus_pada: string | null;
  dibatalkan_pada: string | null;
  alasan_batal: string | null;
  foto_url?: string | null;
};

export type Reservasi = {
  id: string;
  toko_id: string;
  pesanan_id: string;
  jenis: "stok" | "slot";
  produk_id: string | null;
  tanggal: string | null;
  jumlah: number;
  status: "ditahan" | "digunakan" | "dilepas";
};

export type RevisiPesanan = {
  id: string;
  toko_id: string;
  pesanan_id: string;
  versi_dasar: number;
  rincian: Record<string, unknown>;
  status: "diusulkan" | "diterapkan" | "gugur";
  dikonfirmasi_pada: string | null;
  dibuat_pada: string;
};

export type MutasiPenjualan = {
  id: string;
  toko_id: string;
  pesanan_id: string;
  jenis: "penjualan" | "refund";
  refund_id: string | null;
  nilai: number;
  terjadi_pada: string;
};

export type Notifikasi = {
  id: string;
  toko_id: string;
  kategori: KategoriNotifikasi;
  kunci_peristiwa: string;
  pesanan_id: string | null;
  pelanggan_id: string | null;
  dibaca_pada: string | null;
  perlu_tindakan: boolean;
  selesai_pada: string | null;
  kedaluwarsa_pada: string | null;
  pengingat_ke: number;
  pengingat_berikutnya: string | null;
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

export type PesananTerdampak = {
  id: string;
  kode: string;
  status: StatusPesanan;
  cara_terima: "ambil" | "antar";
  pelanggan_nama: string | null;
  tautan: string;
};

export type TanggalTutupTersimpan = TanggalTutup & {
  pesanan_terdampak: PesananTerdampak[];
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
  peran?: "pendamping" | "asisten" | "toko";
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

export type ProdukPublik = Pick<
  Produk, "id" | "nama" | "deskripsi" | "harga" | "satuan" | "cara_jual" | "stok" | "detail_wajib" | "foto_url" | "urutan"
>;

export type Katalog = {
  toko: Pick<Toko,
    "nama" | "slug" | "deskripsi" | "alamat" | "jam_buka" | "warna" | "nomor_whatsapp" | "logo_url" |
    "foto_sampul" | "gaya" | "buka_pukul" | "tutup_pukul" | "hari_buka" | "minimal_hari_pesan" | "ongkir" | "wilayah_antar"
  > & { cara_terima: CaraTerima[] };
  produk: ProdukPublik[];
};

export type PesananRingkas = Pesanan & {
  pelanggan: Pick<Pelanggan, "id" | "nama" | "kanal">;
  jumlah_item: number;
  bukti: Pick<BuktiBayar, "status">[];
  pembayaran: Pembayaran | null;
};

export type PesananTerjadwal = Pick<
  Pesanan,
  "id" | "kode" | "status" | "tanggal_ambil" | "jam_ambil" | "cara_terima" | "alamat_antar" | "catatan"
> & {
  pelanggan: Pick<Pelanggan, "nama">;
  item: Pick<PesananItem, "nama_produk" | "jumlah" | "detail">[];
};

export type KandidatBukti = {
  pesan_id: string;
  foto_url: string | null;
  dikirim_pada: string;
  alasan: string;
};

export type PesananDetail = Pesanan & {
  gangguan_kiriman?: string;
  pelanggan: Pick<Pelanggan, "id" | "nama" | "kanal">;
  item: PesananItem[];
  bukti: (Pick<BuktiBayar, "id" | "status" | "temuan" | "dibuat_pada"> & {
    foto_url: string | null;
    pesan_id?: string | null;
    tepat_waktu?: boolean | null;
    nomor_percobaan?: number | null;
    dikirim_pada?: string | null;
  })[];
  kandidat_bukti?: KandidatBukti[];
  pesan: Pick<Pesan, "id" | "arah" | "isi" | "dibuat_pada" | "foto_url">[];
  jejak: JejakAgen[];
  pembayaran?: Pembayaran | null;
  kasus?: Kasus[];
  refund?: Refund[];
  reservasi?: Reservasi[];
  revisi?: RevisiPesanan[];
};

export type Percakapan = {
  pelanggan: Pelanggan;
  pesan: Pesan[];
  mode_percakapan: ModePercakapan;
  manual_sampai: string | null;
};

export type Ringkasan = {
  total_penjualan: number;
  jumlah_pesanan: number;
  harian: { tanggal: string; total: number; jumlah_pesanan: number }[];
  terlaris: { produk_id: string; nama_produk: string; jumlah: number }[];
};
