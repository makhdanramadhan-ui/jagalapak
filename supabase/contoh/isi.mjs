import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: kunci, SANDI_CONTOH: sandi } = process.env;
if (!url || !kunci || !sandi) {
  throw new Error("Isi NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, dan SANDI_CONTOH");
}
const db = createClient(url, kunci, { auth: { persistSession: false, autoRefreshToken: false } });

const TOKO = [
  {
    email: "kuebunda@example.com",
    sandi,
    profil: {
      nama: "Kue Bunda",
      slug: "kue-bunda",
      deskripsi: "Kue rumahan yang dipanggang setiap pagi di Dramaga.",
      alamat: "Jalan Kenanga 12, Dramaga, Bogor",
      jam_buka: "Senin-Sabtu, 08.00-17.00",
      gaya_bahasa: "santai",
      warna: "cokelat",
      minimal_hari_pesan: 2,
      kapasitas_harian: 5,
    },
    kue: [
      ["Brownies Panggang", 55000, "kotak", "siap", 24, "Cokelat pekat, pinggirnya renyah. Isi 12 potong.", [], "brownies"],
      ["Bolu Marmer Pandan", 65000, "loyang", "siap", 10, "Bolu lembut dengan pandan dan cokelat, satu loyang.", [], "bolu-marmer"],
      ["Kue Ulang Tahun Cokelat", 185000, "kue", "preorder", 0, "Diameter 20 cm, untuk 10 orang.", ["tulisan di kue"], "kue-ulang-tahun"],
      ["Cupcake Ceri", 90000, "kotak", "preorder", 0, "Satu kotak isi 6.", ["warna krim"], "cupcake-ceri"],
    ],
    aturan: [
      ["DP", "DP 50% setelah pesanan diterima, sisanya saat kue diambil."],
      ["Pengambilan", "Kue diambil sendiri di toko. Antar hanya untuk Kecamatan Dramaga, ongkos Rp10.000."],
      ["Pembatalan", "Pesanan bisa dibatalkan paling lambat satu hari sebelum diambil."],
    ],
  },
  {
    email: "dapurrani@example.com",
    sandi: randomBytes(24).toString("base64url"),
    profil: {
      nama: "Dapur Rani",
      slug: "dapur-rani",
      deskripsi: "Jajanan pasar dan kue potong untuk arisan dan acara kecil.",
      alamat: "Jalan Melati 5, Ciomas, Bogor",
      jam_buka: "Setiap hari, 07.00-15.00",
      gaya_bahasa: "sopan",
      warna: "hijau",
      minimal_hari_pesan: 1,
      kapasitas_harian: 8,
    },
    kue: [
      ["Klepon", 30000, "kotak", "siap", 20, "Isi gula merah cair, satu kotak 15 butir.", [], "klepon"],
      ["Red Velvet Potong", 32000, "potong", "siap", 12, "Dengan krim keju dan stroberi.", [], "red-velvet"],
      ["Cupcake Rasberi", 120000, "kotak", "preorder", 0, "Satu kotak isi 6.", ["warna krim"], "cupcake-rasberi"],
    ],
    aturan: [
      ["Pembayaran", "Dibayar lunas saat kue diambil."],
      ["Pengiriman", "Belum bisa mengantar. Kue diambil di toko."],
    ],
  },
];

function wajib({ data, error }) {
  if (error) throw error;
  return data;
}

for (const { email, sandi: kataSandi, profil, kue, aturan } of TOKO) {
  const ada = wajib(await db.from("toko").select("id").eq("slug", profil.slug).maybeSingle());
  if (ada) {
    console.log(`${profil.nama} sudah ada, dilewati`);
    continue;
  }
  const { user } = wajib(await db.auth.admin.createUser({ email, password: kataSandi, email_confirm: true }));
  const { id: tokoId } = wajib(await db.from("toko").update(profil).eq("pemilik_id", user.id).select("id").single());
  for (const [nama, harga, satuan, cara_jual, stok, deskripsi, detail_wajib, foto] of kue) {
    const isi = { toko_id: tokoId, nama, harga, satuan, cara_jual, stok, deskripsi, detail_wajib };
    const { id } = wajib(await db.from("produk").insert(isi).select("id").single());
    const jalur = `${tokoId}/${id}/${foto}.jpg`;
    wajib(
      await db.storage.from("foto").upload(jalur, readFileSync(join(import.meta.dirname, "foto", `${foto}.jpg`)), {
        contentType: "image/jpeg",
        cacheControl: "31536000",
      }),
    );
    const { publicUrl } = db.storage.from("foto").getPublicUrl(jalur).data;
    wajib(await db.from("produk").update({ foto_url: publicUrl }).eq("id", id));
  }
  wajib(await db.from("pengetahuan").insert(aturan.map(([topik, isi]) => ({ toko_id: tokoId, topik, isi }))));
  wajib(await db.from("toko").update({ status: "aktif" }).eq("id", tokoId));
  console.log(`${profil.nama} siap di /toko/${profil.slug}`);
}
