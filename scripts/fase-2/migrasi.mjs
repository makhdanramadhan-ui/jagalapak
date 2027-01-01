// Matriks uji migrasi v2: kosong (kanonik), dasar saja, dasar + Instagram main,
// dan varian pembayaran 67ef329 dengan atau tanpa tambahan tampilan.
// Setiap skenario memakai database terpisah di klaster PostgreSQL sementara.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { randomBytes } from "node:crypto";

const akar = resolve(import.meta.dirname, "../..");
const folderMigrasi = join(akar, "supabase/migrations");
const pgBin = process.env.PG_BIN ?? "C:\\Program Files\\PostgreSQL\\18\\bin";
const prog = (nama) => join(pgBin, nama);
const sementara = mkdtempSync(join(tmpdir(), "kuelola-v2-migrasi-"));
const data = join(sementara, "pg");
const sandi = join(sementara, "pw");
const env = { ...process.env };
for (const k of Object.keys(env)) if (k.startsWith("PG")) delete env[k];
env.PGPASSWORD = randomBytes(32).toString("hex");
const opsi = { env, encoding: "utf8", windowsHide: true, timeout: 60000 };

let port;

function psql(db, input, { bolehGagal = false } = {}) {
  try {
    return execFileSync(
      prog("psql"),
      ["-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-p", String(port), "-U", "postgres", "-d", db],
      { ...opsi, input, stdio: "pipe" },
    ).trim();
  } catch (e) {
    if (bolehGagal) return String(e.stderr ?? e.message);
    throw new Error(`psql ${db} gagal:\n${e.stderr ?? e.message}`);
  }
}
const sql = (db, teks) => psql(db, teks);
const file = (db, path) => psql(db, readFileSync(path, "utf8"));
const gitShow = (path) => execFileSync("git", ["-C", akar, "show", path], { ...opsi, stdio: "pipe" });
const daftar = (nama) => readdirSync(folderMigrasi).filter((n) => n.startsWith(nama)).sort().map((n) => join(folderMigrasi, n));

const lingkungan = readFileSync(join(akar, "supabase/uji/lingkungan.sql"), "utf8");
const lingkunganTanpaRole = lingkungan.replace(/^create role .*;$/gm, "");

const base = join(folderMigrasi, "20261231060000_jagalapak.sql");
const instagramMain = join(folderMigrasi, "20270101000000_instagram.sql");
const migrasiV2 = readdirSync(folderMigrasi).filter((n) => n > "20270102000000").sort().map((n) => join(folderMigrasi, n));

assert.ok(migrasiV2.length > 0, "Migrasi v2 belum ada");

const pembayaran67 = gitShow("67ef329:supabase/migrations/20270101000000_instagram_pembayaran_notifikasi.sql");
const tampilan67 = gitShow("67ef329:supabase/migrations/20270102000000_tampilan_dan_jarak.sql");

const fixture = `
insert into auth.users (id) values ('11111111-1111-1111-1111-111111111111') on conflict do nothing;
update public.toko set nama = 'Kue Bunda', slug = 'kue-bunda', deskripsi = 'contoh', alamat = 'Dramaga',
  jam_buka = '08.00-17.00', minimal_hari_pesan = 1
where pemilik_id = '11111111-1111-1111-1111-111111111111';
insert into public.pelanggan (toko_id, kanal, id_kanal, nama)
select id, 'web', 'tamu-1', 'Tamu' from public.toko where slug = 'kue-bunda';
insert into public.produk (toko_id, nama, harga, cara_jual, stok)
select id, 'Bolu', 50000, 'siap', 5 from public.toko where slug = 'kue-bunda';
update public.toko set status = 'aktif' where slug = 'kue-bunda';
insert into public.pesanan (toko_id, pelanggan_id, tanggal_ambil, total, catatan)
select t.id, c.id, current_date + 2, 50000, 'warisan'
from public.toko t join public.pelanggan c on c.toko_id = t.id
where t.slug = 'kue-bunda' and c.id_kanal = 'tamu-1';
insert into public.pesanan_item (pesanan_id, produk_id, jumlah, detail)
select p.id, b.id, 1, '{}'::jsonb
from public.pesanan p join public.produk b on b.toko_id = p.toko_id
where p.catatan = 'warisan' and b.nama = 'Bolu';
update public.pesanan set status = 'menunggu' where catatan = 'warisan';
`;

const wajibPublik = [
  "toko", "pengetahuan", "produk", "pelanggan", "pesan", "pesanan", "pesanan_item",
  "tanggal_tutup", "pesan_pendamping", "jejak_agen", "bukti_bayar", "langganan_notifikasi",
  "revisi_pesanan", "pembayaran", "reservasi", "refund", "mutasi_penjualan", "notifikasi", "kasus_pesanan",
];
const wajibPrivate = ["kuota", "pemicu", "integrasi_instagram", "akses_dokumen", "operasi", "pekerjaan", "riwayat_pesanan"];

function tandaTangan(db, nama) {
  const kolom = sql(db, `select table_schema || '.' || table_name || '|' || column_name || '|' || udt_name || '|' || is_nullable
    from information_schema.columns where table_schema in ('public', 'private') order by 1`);
  assert.ok(kolom.length > 0, `${nama}: skema kosong`);
  return kolom;
}

function periksaSkenario(nama, preMigrasi, { kanonik = false } = {}) {
  sql("postgres", `drop database if exists ${nama}; create database ${nama};`);
  psql(nama, lingkunganTanpaRole);
  let tokoSebelum;
  let pesananSebelum;
  if (kanonik) {
    for (const f of readdirSync(folderMigrasi).sort()) file(nama, join(folderMigrasi, f));
  } else {
    for (const teks of preMigrasi) psql(nama, teks);
    sql(nama, fixture);
    tokoSebelum = JSON.parse(sql(nama, "select to_jsonb(t) from public.toko t where slug = 'kue-bunda'"));
    pesananSebelum = sql(nama, "select count(*) from public.pesanan");
    for (const f of migrasiV2) file(nama, f);

    const tokoSesudah = JSON.parse(sql(nama, "select to_jsonb(t) from public.toko t where slug = 'kue-bunda'"));
    for (const [k, v] of Object.entries(tokoSebelum)) {
      assert.deepEqual(tokoSesudah[k], v, `${nama}: kolom toko.${k} berubah oleh migrasi v2`);
    }
    assert.equal(sql(nama, `select perlu_rekonsiliasi from public.pesanan where catatan = 'warisan'`), "t",
      `${nama}: pesanan warisan harus ditandai perlu_rekonsiliasi`);
    assert.equal(sql(nama, "select count(*) from public.pembayaran"), "0", `${nama}: migrasi tidak boleh membuat pembayaran`);
    assert.equal(sql(nama, "select count(*) from public.reservasi"), "0", `${nama}: migrasi tidak boleh membuat reservasi`);
    assert.equal(sql(nama, "select count(*) from public.pesanan"), pesananSebelum, `${nama}: jumlah pesanan berubah`);
  }

  const publik = new Set(sql(nama, "select table_name from information_schema.tables where table_schema = 'public'").split(/\r?\n/));
  for (const t of wajibPublik) assert.ok(publik.has(t), `${nama}: tabel public.${t} hilang`);
  const privat = new Set(sql(nama, "select table_name from information_schema.tables where table_schema = 'private'").split(/\r?\n/));
  for (const t of wajibPrivate) assert.ok(privat.has(t), `${nama}: tabel private.${t} hilang`);

  const fungsiLama = sql(nama, `select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'public' and p.proname in ('setujui_pesanan', 'batalkan_kedaluwarsa'))
       or (n.nspname = 'private' and p.proname in ('simpan_draf', 'proses_persetujuan', 'cek_stok'))`);
  assert.equal(fungsiLama, "0", `${nama}: fungsi lama masih ada`);

  const fungsiBaru = sql(nama, `select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('stok_ditahan', 'pemicu_sah')`);
  assert.equal(fungsiBaru, "2", `${nama}: stok_ditahan/pemicu_sah belum ada`);

  const tanpaRls = sql(nama, `select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public', 'private') and c.relkind = 'r' and not c.relrowsecurity`);
  assert.equal(tanpaRls, "0", `${nama}: ada tabel tanpa RLS`);

  const tolakBaca = psql(nama, "begin; set local role authenticated; select count(*) from public.pembayaran; rollback;", { bolehGagal: true });
  assert.match(tolakBaca, /permission denied/i, `${nama}: authenticated masih bisa membaca pembayaran`);

  const tolakTulis = psql(nama, `begin; set local role service_role;
    insert into public.pesanan (toko_id, pelanggan_id, tanggal_ambil, total)
    select t.id, c.id, current_date + 3, 1000 from public.toko t join public.pelanggan c on c.toko_id = t.id limit 1;
    rollback;`, { bolehGagal: true });
  assert.match(tolakTulis, /permission denied/i, `${nama}: service_role masih bisa menulis langsung ke pesanan`);

  assert.equal(sql(nama, "select count(*) from public.stok_ditahan('00000000-0000-0000-0000-000000000000')"), "0",
    `${nama}: stok_ditahan v2 harus kosong sebelum ada reservasi`);

  return tandaTangan(nama, nama);
}

try {
  const socket = createServer();
  await new Promise((ok, gagal) => socket.once("error", gagal).listen(0, "127.0.0.1", ok));
  port = socket.address().port;
  await new Promise((ok) => socket.close(ok));

  writeFileSync(sandi, env.PGPASSWORD, { mode: 0o600 });
  execFileSync(prog("initdb"), ["-D", data, "-U", "postgres", "-A", "scram-sha-256", "--pwfile=" + sandi,
    "--locale=C", "-E", "UTF8", "--no-sync"], opsi);
  unlinkSync(sandi);
  execFileSync(prog("pg_ctl"), ["-D", data, "-l", join(sementara, "postgres.log"),
    "-o", `-p ${port} -h 127.0.0.1`, "-w", "start"], { ...opsi, stdio: "ignore" });
  psql("postgres", lingkungan);

  const hasil = new Map();
  hasil.set("kosong", periksaSkenario("uji_kosong", [], { kanonik: true }));
  hasil.set("dasar", periksaSkenario("uji_dasar", [readFileSync(base, "utf8")]));
  hasil.set("dasar_instagram", periksaSkenario("uji_dasar_ig", [readFileSync(base, "utf8"), readFileSync(instagramMain, "utf8")]));
  hasil.set("pembayaran", periksaSkenario("uji_bayar", [readFileSync(base, "utf8"), pembayaran67]));
  hasil.set("pembayaran_tampilan", periksaSkenario("uji_bayar_tampil", [readFileSync(base, "utf8"), pembayaran67, tampilan67]));

  const acuan = hasil.get("dasar");
  for (const [nama, ttd] of hasil) {
    assert.deepEqual(ttd, acuan, `skema ${nama} tidak setara dengan dasar`);
  }

  console.log(`Lulus matriks migrasi v2: ${[...hasil.keys()].join(", ")}; skema target setara.`);
} finally {
  if (existsSync(join(data, "postmaster.pid"))) {
    try {
      execFileSync(prog("pg_ctl"), ["-D", data, "-m", "fast", "-w", "stop"], opsi);
    } catch { /* dibersihkan di bawah */ }
  }
  rmSync(sementara, { recursive: true, force: true, maxRetries: 3 });
}
