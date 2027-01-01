import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";

// Contoh ekspektasi kontrak v2. Tidak diimpor oleh aplikasi atau pekerja.
function tenggat(cara, riwayat, profil = "produksi") {
  const pertama = riwayat.find((kirim) => kirim.sukses);
  if (cara !== "di_muka" || !pertama) return null;
  const detik = { produksi: 10800, uji_cepat: 120 }[profil];
  assert.ok(detik);
  return Date.parse(pertama.waktu) + detik * 1000;
}

const gagal = { sukses: false, waktu: "2027-01-01T08:00:00+07:00" };
const sukses = { sukses: true, waktu: "2027-01-01T08:05:00+07:00" };
const ulang = { sukses: true, waktu: "2027-01-01T08:06:00+07:00" };

test("salinan uji tidak mewarisi konfigurasi layanan", () => {
  assert.equal(existsSync(".env.local"), false);
  assert.equal(process.env.KUELOLA_PROFIL_WAKTU, "uji_cepat");
  assert.equal(Object.keys(process.env).some((k) => /SUPABASE|DATABASE_URL|VERCEL|VAPID|ACCESS_TOKEN|API_KEY/i.test(k)), false);
});

test("tanpa instruksi sukses atau bayar saat ambil tidak ada hitung mundur", () => {
  assert.equal(tenggat("di_muka", []), null);
  assert.equal(tenggat("di_muka", [gagal]), null);
  assert.equal(tenggat("saat_ambil", [sukses]), null);
});

test("pengiriman ulang tidak memperpanjang batas 3 jam atau 2 menit", () => {
  const riwayat = [gagal, sukses, ulang];
  assert.equal(tenggat("di_muka", riwayat), Date.parse("2027-01-01T11:05:00+07:00"));
  assert.equal(tenggat("di_muka", riwayat, process.env.KUELOLA_PROFIL_WAKTU), Date.parse("2027-01-01T08:07:00+07:00"));
});

test("DM tepat di batas tetap tepat waktu meski dibaca pada siklus Cron berikutnya", () => {
  const batas = tenggat("di_muka", [sukses]);
  const pesan = { waktu_kanal: Date.parse("2027-01-01T11:05:00+07:00") };
  const siklusSebelumnya = Date.parse("2027-01-01T11:04:53+07:00");
  const dibaca = siklusSebelumnya + 10_000;
  assert.ok(dibaca > batas);
  assert.ok(pesan.waktu_kanal <= batas);
  assert.ok(pesan.waktu_kanal + 1 > batas);
});

test("dashboard tidak menjadwalkan pembacaan DM kedua", () => {
  const layout = readFileSync("app/dashboard/layout.tsx", "utf8");
  assert.doesNotMatch(layout, /PantauInstagram|instagram\/periksa/);
  assert.equal(existsSync("app/dashboard/pantau-instagram.tsx"), false);
  const pemicu = readFileSync("app/api/pemicu/route.ts", "utf8");
  assert.match(pemicu, /pemicuSah\(request\)/);
  assert.match(pemicu, /catatPesanInstagram\(/);
});
