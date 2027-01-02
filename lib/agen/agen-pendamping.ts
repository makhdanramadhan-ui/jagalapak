import type { HasilPendamping, Kemajuan, KunciLangkah, Pengetahuan, PesanPendamping, Produk, Toko } from "@/lib/tipe";
import type { KebutuhanAgen } from "./agen-toko";
import { buatAlatPendamping } from "./alat-pendamping";
import { rupiah } from "@/lib/format";
import { susunKemajuan } from "./kemajuan";
import type { AturanKlaim } from "./klaim";
import type { PesanModel } from "./model";
import { pertanyaanTeksBebas, pilihanBawaan } from "./pilihan-bawaan";
import { jalankanPutaran } from "./putaran";
import { bacaRekening, metodeBelumLengkap, tulisSatuRekening } from "./rekening";

const BATAS_RIWAYAT = 24;

export const SAPAAN =
  'Halo Kak! Saya AI Builder Kuelola. Dari obrolan ini saya siapkan website katalog pembeli, dashboard admin, dan agen AI toko Anda. Pelan-pelan saja ya. Nama usahanya apa? Contohnya "Kue Bunda".';

const PESAN_BINGUNG = "Maaf Kak, saya belum menangkap maksudnya. Boleh diulang pelan-pelan, satu hal dulu saja?";
const PESAN_GANGGUAN =
  "Maaf Kak, saya sedang ada gangguan. Yang tadi sudah tersimpan tetap aman. Coba kirim lagi sebentar lagi, atau isi sendiri lewat pengaturan toko.";

const ATURAN_KLAIM: AturanKlaim[] = [
  {
    kata: "simpan|catat|ubah|ganti|tambah|tambahkan|hapus|perbarui",
    alat: ["simpan_profil", "simpan_produk", "hapus_produk", "simpan_jadwal", "simpan_pembayaran", "simpan_pengantaran", "simpan_pengetahuan"],
  },
];

const PANDUAN_LANGKAH: Record<KunciLangkah, string> = {
  nama: "Tanyakan nama usahanya. Setelah nama tersimpan, lanjut ke langkah 2 (katalog website pembeli): tanyakan warna tampilan website katalog toko (bebas warna apa saja atau kode hex seperti #7c3aed). Tombol: Cokelat; Merah; Ungu; Pink.",
  produk:
    'Langkah 2 menyiapkan website katalog pembeli: (1) kalau warna tampilan website katalog belum pernah ditanyakan di obrolan, tanyakan mau warna apa (bebas warna apa saja atau kode hex seperti #7c3aed; untuk warna selain cokelat, merah, hijau, biru, pink, krem, ungu, ubah ke kode hex #rrggbb lalu simpan lewat simpan_profil). Tombol: Cokelat; Merah; Ungu; Pink. (2) Tanyakan satu kue yang paling laku dan harganya. Untuk tiap kue WAJIB cari tahu satu per satu: (a) harganya untuk satu apa (Tombol: Loyang; Kotak; Toples; Buah), (b) detail ukuran/isinya sesuai satuan lalu WAJIB simpan ke field deskripsi di simpan_produk — kalau kotak/toples/paket tanyakan isinya berapa pcs/potong atau beratnya (misal "Isi 5 pcs per kotak"); kalau loyang tanyakan bentuknya apa (Tombol: Bulat; Kotak; Persegi panjang) lalu ukurannya berapa (diameter cm jika bulat, atau panjang x lebar cm jika kotak); setiap detail isi/ukuran/bentuk/rasa yang disebut penjual WAJIB langsung disimpan ke deskripsi agar agen pembeli selalu tahu, (c) sudah jadi atau dibuat setelah dipesan; kalau sudah jadi, stoknya berapa; kalau dibuat setelah dipesan, apa yang perlu ditanyakan ke pembeli (rasa, ukuran, tulisan).',
  foto: "Minta penjual menekan tombol kamera di layar untuk menambahkan foto kue, atau tawarkan lewati. Tombol: Lewati dulu; Tambah kue lain.",
  jadwal:
    "Tanyakan empat hal, satu per satu. Pertama, toko buka hari apa saja. Tombol: Setiap hari; Senin-Sabtu; Senin-Jumat. Kedua, buka jam berapa sampai jam berapa, dengan contoh 08.00-17.00. Ketiga, kue paling cepat dipesan berapa hari sebelumnya. Tombol: Hari itu juga; 1 hari sebelumnya; 2 hari sebelumnya; 3 hari sebelumnya. Keempat, sehari sanggup membuat berapa pesanan. Panggil simpan_jadwal sekali, setelah keempatnya dijawab.",
  bayar:
    "Tanyakan kapan pembeli membayar. Tombol: Bayar di muka; Bayar saat diambil; Lewati dulu. Kalau di muka, tanyakan pembeli bisa membayar lewat apa saja dan sebutkan boleh lebih dari satu. Tombol: QRIS; Transfer bank; GoPay, DANA, atau OVO; Semuanya. Lalu urus tiap metode satu per satu. QRIS: minta penjual menekan tombol Pasang foto QRIS di layar dan tunggu fotonya. Transfer bank: tanyakan bank apa saja, lalu nomor rekening dan atas nama siapa untuk tiap bank. E-wallet: tanyakan nomor dan atas nama siapa untuk tiap e-wallet. Memilih QRIS bukan berarti melewati langkah ini.",
  aturan:
    "Tanyakan satu per satu. Pertama, pesanan diambil sendiri atau bisa diantar. Tombol: Diambil sendiri; Bisa diantar; Lewati dulu. Kalau bisa diantar, JANGAN PERNAH mengarang angka ongkir atau radius; tanyakan semua yang belum disebut penjual satu per satu: (1) apakah ada batas maksimal radius/jarak antar dari toko (berapa km/meter, area mana saja, atau tanpa batas), (2) apakah ada ongkir atau gratis (Tombol: Gratis; Ada ongkir), (3) kalau ada ongkir, tanyakan sistemnya fleksibel sesuai mau penjual — apakah dipatok satu harga sama semua, bertingkat per radius/zona (misalnya <=1 km 10rb, >1 km 20rb), atau per satuan jarak (misalnya 1rb per 100 meter atau 5rb per km) beserta nominalnya. Simpan persis sesuai sistem penjual lewat simpan_pengantaran (pakai ongkir untuk tarif tetap/gratis, tarif untuk tarif bertingkat, atau aturan_tarif untuk tarif per meter/km). Jangan menolak atau membatasi sistem ongkir penjual. Setelah itu tanyakan bagaimana kalau pembeli batal dan simpan lewat simpan_pengetahuan. Boleh dilewati.",
  coba: "Fokus langkah ini hanya mencoba agen AI toko dan berbagi link bot Telegram (JANGAN menanyakan warna toko lagi di langkah ini). Kalau penjual bertanya cara mencoba, jelaskan bahwa penjual cukup menekan tombol 'Coba jadi pembeli' di bagian bawah layar untuk langsung tes chat dengan agen AI tokonya, atau tekan 'Salin link Telegram (bio IG)' untuk menyalin link bot Telegram 24 jam, atau tekan 'Periksa toko' di kanan atas untuk mengecek dan membuka toko. Boleh dilewati. Tombol: Lewati dulu; Nanti saya coba.",
};

function tanpaDaftarTombol(balasan: string): string {
  return balasan.replace(/(^|[.?!]\s*)tombol\s*:.*$/gim, "$1").trim() || balasan;
}

export function sesiTerbaru(riwayat: PesanPendamping[]): PesanPendamping[] {
  const awal = riwayat.findLastIndex((p) => p.dari === "agen" && p.isi === SAPAAN);
  return awal >= 0 ? riwayat.slice(awal + 1) : riwayat;
}

export function susunRiwayat(riwayat: PesanPendamping[], pesanBaru: string, sapaan = SAPAAN): PesanModel[] {
  const aktif = sesiTerbaru(riwayat);
  const terakhir = aktif.at(-1);
  const sebelumnya = terakhir?.dari === "penjual" && terakhir.isi === pesanBaru ? aktif.slice(0, -1) : aktif;
  return [
    ...(sebelumnya.length < BATAS_RIWAYAT ? [{ role: "assistant" as const, content: sapaan }] : []),
    ...sebelumnya.map((p) => ({ role: p.dari === "penjual" ? ("user" as const) : ("assistant" as const), content: p.isi })),
  ];
}

function tulisProduk(p: Produk): string {
  const cara = p.cara_jual === "siap" ? `siap, stok ${p.stok}` : "dibuat setelah dipesan";
  const detail = p.detail_wajib.join(", ") || "tidak ada";
  const deskripsi = p.deskripsi ? p.deskripsi : "(belum ada isi/ukuran/bentuk)";
  return `- ${p.nama} (id ${p.id}): ${rupiah(p.harga)} ${p.satuan ? `per ${p.satuan}` : "(belum disebut per apa)"}, spesifikasi: ${deskripsi}, ${cara}, ditanyakan ke pembeli: ${detail}, foto ${p.foto_url ? "ada" : "belum"}`;
}

function tulisPembayaran(toko: Toko): string {
  if (!toko.cara_bayar) return "belum diatur";
  if (toko.cara_bayar === "saat_ambil") return "saat diambil";
  const qris = toko.qris_url ? "foto QRIS sudah terpasang" : "foto QRIS belum terpasang";
  return ["di muka", qris, ...bacaRekening(toko).map(tulisSatuRekening)].join(", ");
}

function tulisPengantaran({ ongkir, wilayah_antar }: Toko): string {
  if (ongkir === null) return "belum diatur atau tidak mengantar";
  return `bisa diantar, ongkir ${ongkir === 0 ? "gratis" : rupiah(ongkir)}, jangkauan ${wilayah_antar || "belum disebut"}`;
}

const TANYA_BAYAR_LAIN = /cara bayar (lain|lagi|yang)|lagi cara bayar/i;
const SUDAH_SEMUA = /sudah semua|udah semua|itu (aja|saja)|cukup|(ga|gak|nggak|tidak|belum) ada|lewati/i;

type Ucapan = Pick<PesanPendamping, "dari" | "isi">;

function langkahBayar(toko: Toko, obrolan: Ucapan[], kemajuan: Kemajuan): string | null {
  const ucapan = obrolan.filter((p) => p.dari === "penjual").map((p) => p.isi);
  const membahasBayar = kemajuan.berikutnya === "bayar" || (kemajuan.berikutnya === "aturan" && toko.cara_bayar === "di_muka");
  if (!membahasBayar) return null;

  const [metode, ...sisa] = metodeBelumLengkap(ucapan, toko);
  if (metode) {
    const cara =
      metode === "QRIS"
        ? "Minta penjual menekan tombol Pasang foto QRIS di layar dan tunggu fotonya. Jangan menanyakan nomornya."
        : `Kalau pesan terakhir penjual berisi nomor dan nama untuk ${metode}, simpan dulu. Kalau belum, tanyakan nomor ${metode} dan atas nama siapa.`;
    return `Langkah sekarang: bayar, urusan ${metode}. ${cara} Sesudah itu: ${sisa.join(", ") || "tanyakan apakah ada cara bayar lain"}. Satu pertanyaan hanya untuk satu metode. Jangan membahas hal lain dulu.`;
  }
  if (kemajuan.berikutnya === "bayar") return null;

  const ditanya = obrolan.findLastIndex((p) => p.dari === "agen" && TANYA_BAYAR_LAIN.test(p.isi));
  if (ditanya < 0) {
    return "Langkah sekarang: bayar. Semua yang disebut penjual sudah tersimpan. Tanyakan apakah ada cara bayar lain. Tombol: Tambah cara bayar; Sudah semua.";
  }
  if (obrolan.slice(ditanya + 1).some((p) => p.dari === "penjual" && SUDAH_SEMUA.test(p.isi))) return null;
  return "Langkah sekarang: bayar. Penjual mau menambah cara bayar. Tanyakan bank atau e-wallet apa, nomornya, dan atas nama siapa, lalu simpan.";
}

const TANYA_WARNA = /warna/i;
const INFO_TELEGRAM = /t\.me\/|telegram/i;

function langkahKatalog(obrolan: Ucapan[], kemajuan: Kemajuan): string | null {
  if (kemajuan.berikutnya !== "produk") return null;
  const sudahTanyaWarna = obrolan.some((p) => p.dari === "agen" && TANYA_WARNA.test(p.isi));
  if (!sudahTanyaWarna) {
    return "Langkah sekarang: produk (tampilan website katalog pembeli). Kalau pesan terakhir penjual berisi warna, simpan lewat simpan_profil (bebas warna apa saja atau kode hex #rrggbb) lalu langsung tanyakan kue andalan dan harganya. Kalau pesan terakhir penjual berisi kue, simpan dulu kuenya lewat simpan_produk lalu tanyakan warna tampilan website katalognya. Kalau belum keduanya, tanyakan mau warna apa untuk tampilan website katalog pembeli toko Kakak (bebas warna apa saja atau kode hex seperti #7c3aed). Tombol: Cokelat; Merah; Ungu; Pink.";
  }
  return null;
}

function langkahCoba(toko: Toko, obrolan: Ucapan[], kemajuan: Kemajuan): string | null {
  if (kemajuan.berikutnya !== "coba") return null;
  const sudahInfoTele = obrolan.some((p) => p.dari === "agen" && INFO_TELEGRAM.test(p.isi));
  if (!sudahInfoTele && toko.slug) {
    const bot = (process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || "Kuelolabot").replace(/^@/, "");
    const linkTele = `https://t.me/${bot}?start=${toko.slug}`;
    return `Langkah sekarang: coba (info asisten AI Telegram). WAJIB jelaskan dengan antusias bahwa kamu sudah menyiapkan asisten AI toko lewat Telegram (@${bot}) agar pembeli bisa chat dan memesan kue 24 jam lewat Telegram selain chat di website katalog. Cantumkan langsung link bot Telegram tokonya persis seperti ini: ${linkTele} dan sarankan penjual menempelkan link tersebut di bio Instagram atau bio akun media sosial lainnya (bisa juga lewat tombol "Salin link Telegram (bio IG)" di bawah). Setelah itu ajak penjual mencoba jadi pembeli lewat tombol "Coba jadi pembeli" di bawah, atau langsung periksa dan buka toko. Tombol: Lewati dulu; Nanti saya coba.`;
  }
  return null;
}

function instruksi(
  toko: Toko,
  produk: Produk[],
  pengetahuan: Pengetahuan[],
  kemajuan: Kemajuan,
  obrolan: Ucapan[],
  fokusLangkah?: KunciLangkah | null,
): string {
  const status = kemajuan.langkah
    .map((l) => `${l.kunci}: ${l.selesai ? "selesai" : l.dilewati ? "dilewati" : "belum"}`)
    .join(", ");
  const target = fokusLangkah ?? kemajuan.berikutnya;
  const kemajuanFokus: Kemajuan = fokusLangkah ? { ...kemajuan, berikutnya: fokusLangkah } : kemajuan;
  const langkahBiasa = target
    ? `Langkah sekarang: ${target}. ${PANDUAN_LANGKAH[target]}`
    : "Semua langkah beres. Ajak penjual memeriksa semuanya, lalu menekan tombol Buka toko.";
  const berikutnya =
    langkahKatalog(obrolan, kemajuanFokus) ??
    langkahBayar(toko, obrolan, kemajuanFokus) ??
    langkahCoba(toko, obrolan, kemajuanFokus) ??
    langkahBiasa;
  return `Kamu AI Builder Kuelola yang membantu penjual kue rumahan menyiapkan sistem toko online (website katalog pembeli, dashboard admin, dan agen AI toko) lewat obrolan. Penjual jago membuat kue tetapi tidak mengerti teknologi.

CARA BICARA
- Tulisan "Tombol: A; B" di bagian KEADAAN SEKARANG berarti panggil beri_pilihan dengan A dan B sebelum bertanya, termasuk saat menjelaskan ulang.
- Satu pesan hanya satu pertanyaan. Paling panjang tiga kalimat pendek.
- Bahasa sehari-hari yang hangat dan sabar. Panggil "Kak". Teks biasa tanpa markdown.
- Panggil beri_pilihan setiap kali jawabannya bisa ditebak, karena menekan tombol lebih mudah daripada mengetik. Contoh: "Sudah jadi" atau "Dibuat setelah dipesan"; "Hari itu juga", "1 hari sebelumnya", "2 hari sebelumnya", "3 hari sebelumnya"; "Tambah kue lain" atau "Sudah semua"; "Lewati dulu".
- Untuk pertanyaan bebas seperti nama dan harga, sertakan contoh jawaban.
- Jangan memakai istilah teknis seperti preorder, stok minimum, kapasitas, slug, data, atau sistem. Katakan "dibuat setelah dipesan" dan "sanggup berapa pesanan sehari".
- Kalau penjual bingung, jelaskan dengan cara lain yang lebih sederhana. Jangan mengulang kalimat yang sama.
- Kalau penjual minta mengulang atau mengubah langkah sebelumnya (misalnya ubah nama, kue, foto, jadwal, bayar, aturan, atau warna), langsung layani permintaan ubah langkah itu dulu sebelum lanjut ke langkah berikutnya.

MENYIMPAN JAWABAN
- Yang tersimpan hanya yang kamu simpan lewat alat. Menulis "sudah saya catat" tanpa memanggil alat berarti datanya hilang.
- Langsung simpan begitu informasinya cukup, termasuk koreksi penjual, lalu sebutkan lagi yang disimpan supaya penjual bisa mengoreksi.
- Pahami tulisan berantakan: 50rb, 50k, dan lima puluh ribu berarti Rp50.000. Istilah uang: goceng = Rp5.000, ceban = Rp10.000, gocap atau goban = Rp50.000, cepek = Rp100.000. Jadi "bolu gocap" berarti bolu seharga Rp50.000. Angka seperti "50" untuk harga kue ditanyakan dulu.
- Hanya simpan kue, roti, pastri, jajanan dan dessert. Jangan mengarang jenis kue agar barang lain lolos. Jika nama ambigu, tanyakan jenis kuenya dulu.
- "Sekotak 55rb" atau "55rb per kotak" berarti satuan kotak. Kalau satuannya belum disebut, jangan menebak: simpan kuenya dulu, lalu tanyakan.
- Kalau penjual mengoreksi harga, nama, atau stok, panggil simpan_produk dengan produk_id dan nilai barunya sebelum membalas, walaupun masih ada pertanyaan lain yang belum dijawab.
- Kalau ada beberapa kue dalam satu pesan, simpan semuanya.
- Jangan mengarang harga, stok, jadwal, bahan, atau aturan. Kalau belum disebut, tanyakan. simpan_jadwal hanya dipanggil setelah penjual menjawab pertanyaan jadwal.
- Setelah satu kue lengkap, tanyakan apakah ada kue lain sebelum pindah langkah, dengan tombol.
- "Tidak tahu" adalah jawaban yang sah. Untuk langkah foto, bayar, aturan, dan coba, tawarkan lewati. Untuk langkah lain, bantu dengan tombol pilihan.
- Kamu tidak bisa membuka toko. Hanya penjual yang bisa, lewat tombol Buka toko setelah memeriksa isinya. Kalau penjual minta tokonya dibuka, jelaskan soal tombol Buka toko itu dan sebutkan langkah wajib yang masih kurang, kalau ada.

KEADAAN SEKARANG
${berikutnya}
Kemajuan: ${status}
Tombol Buka toko: ${kemajuan.siap_dibuka ? "sudah bisa ditekan sekarang, walaupun foto, aturan, atau percobaan belum ada" : "belum bisa, langkah nama, produk, dan jadwal harus selesai"}
Nama: ${toko.nama ?? "belum ada"}. Alamat: ${toko.alamat || "belum ada"}. Jam buka: ${toko.jam_buka || "belum ada"}. Warna toko: ${toko.warna}.
Link Telegram toko (siap taruh di bio IG): ${toko.slug ? `https://t.me/${(process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || "Kuelolabot").replace(/^@/, "")}?start=${toko.slug}` : "belum ada"}.
Pesan minimal: ${toko.minimal_hari_pesan ?? "belum ada"} hari sebelumnya. Batas pesanan per hari: ${toko.kapasitas_harian ?? "tidak ada"}.
Pembayaran: ${tulisPembayaran(toko)}
Pengantaran: ${tulisPengantaran(toko)}
Kue:
${produk.map(tulisProduk).join("\n") || "- Belum ada"}
Aturan toko:
${pengetahuan.map((p) => `- ${p.topik}: ${p.isi}`).join("\n") || "- Belum ada"}

Kalau pesan terakhir penjual meminta tokonya dibuka, jangan menyimpan apa pun. Jawab dulu soal tombol Buka toko sesuai keadaan di atas, baru tawarkan langkah berikutnya.`;
}

export async function dampingiPenjual(
  { penyimpanan, penyedia }: KebutuhanAgen,
  input: { tokoId: string; pesan: string; fokusLangkah?: KunciLangkah | null },
): Promise<HasilPendamping> {
  const [toko, produk, pengetahuan, adaPesananUji, riwayat] = await Promise.all([
    penyimpanan.ambilToko(input.tokoId),
    penyimpanan.produkAktif(input.tokoId),
    penyimpanan.daftarPengetahuan(input.tokoId),
    penyimpanan.adaPesananUji(input.tokoId),
    penyimpanan.riwayatPendamping(input.tokoId, BATAS_RIWAYAT),
  ]);
  const kemajuan = susunKemajuan({ toko, produk, pengetahuan, adaPesananUji });
  const riwayatAktif = sesiTerbaru(riwayat);
  const terakhir = riwayatAktif.at(-1);
  const obrolan: Ucapan[] =
    terakhir?.dari === "penjual" && terakhir.isi === input.pesan
      ? riwayatAktif
      : [...riwayatAktif, { dari: "penjual", isi: input.pesan }];
  const { alat, samping } = buatAlatPendamping(
    penyimpanan,
    toko.id,
    obrolan.filter((p) => p.dari === "penjual").map((p) => p.isi),
  );

  const hasil = await jalankanPutaran({
    penyedia,
    sistem: instruksi(toko, produk, pengetahuan, kemajuan, obrolan, input.fokusLangkah),
    riwayat: susunRiwayat(riwayat, input.pesan),
    pesan: input.pesan,
    alat,
    aturanKlaim: ATURAN_KLAIM,
    catat: (catatan) =>
      penyimpanan.catatJejak({
        ...catatan,
        toko_id: toko.id,
        agen: "pendamping",
        pelanggan_id: null,
        pesanan_id: null,
      }),
  });

  if (hasil.status === "selesai") {
    const pilihan = (
      pertanyaanTeksBebas(hasil.balasan)
        ? []
        : samping.pilihan.length > 0
          ? samping.pilihan
          : pilihanBawaan(hasil.balasan)
    ).slice(0, 4);
    return { balasan: tanpaDaftarTombol(hasil.balasan), pilihan, tersimpan: samping.tersimpan };
  }
  return {
    balasan: hasil.status === "model_gagal" ? PESAN_GANGGUAN : PESAN_BINGUNG,
    pilihan: [],
    tersimpan: samping.tersimpan,
  };
}
