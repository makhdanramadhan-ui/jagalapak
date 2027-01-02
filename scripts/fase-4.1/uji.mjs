// Uji migrasi Phase 4.1 pada klaster PostgreSQL sementara.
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
const sementara = mkdtempSync(join(tmpdir(), "kuelola-fase-4-1-"));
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

const lingkungan = readFileSync(join(akar, "supabase/uji/lingkungan.sql"), "utf8");
const tanpaRole = lingkungan.replace(/^create role .*;$/gm, "");
const namaMigrasi = readdirSync(folderMigrasi).sort();
const batas14 = "20270114000000_hapus_toko_v2.sql";
const migrasi14 = join(folderMigrasi, batas14);
const migrasi15 = join(folderMigrasi, "20270115000000_satuan_produk.sql");
const pemulihan = join(import.meta.dirname, "perbaiki-satuan-manual.sql");

function clone(nama) {
  sql("postgres", `drop database if exists ${nama}; create database ${nama} template tpl14;`);
}

function infoSatuan(db) {
  return JSON.parse(sql(db, `select json_build_object(
    'ada', exists(select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'produk' and column_name = 'satuan'),
    'tipe', (select data_type from information_schema.columns
      where table_schema = 'public' and table_name = 'produk' and column_name = 'satuan'),
    'nullable', (select is_nullable from information_schema.columns
      where table_schema = 'public' and table_name = 'produk' and column_name = 'satuan'),
    'default', (select column_default from information_schema.columns
      where table_schema = 'public' and table_name = 'produk' and column_name = 'satuan'),
    'cek', (select pg_get_constraintdef(c.oid) from pg_constraint c
      where c.conrelid = 'public.produk'::regclass and c.conname = 'produk_satuan_pendek' and c.contype = 'c'),
    'cek_valid', coalesce((select c.convalidated from pg_constraint c
      where c.conrelid = 'public.produk'::regclass and c.conname = 'produk_satuan_pendek' and c.contype = 'c'), false)
  )::text`));
}

function pastikanSatuan(db, label) {
  const info = infoSatuan(db);
  assert.equal(info.ada, true, `${label}: kolom satuan tidak ada`);
  assert.equal(info.tipe, "text", `${label}: tipe satuan bukan text`);
  assert.equal(info.nullable, "NO", `${label}: satuan masih nullable`);
  assert.equal(info.default, "''::text", `${label}: default satuan salah`);
  assert.match(String(info.cek), /char_length\(satuan\) <= 20/, `${label}: check satuan tidak sesuai`);
  assert.equal(info.cek_valid, true, `${label}: check satuan tidak tervalidasi`);
}

function audit(db) {
  const keluaran = psql(db, readFileSync(join(akar, "supabase/audit-skema-fase-4-1.sql"), "utf8"));
  const baris = keluaran.split(/\r?\n/).filter(Boolean);
  assert.equal(baris.length, 4, `audit harus mengembalikan 4 bagian, dapat ${baris.length}:\n${keluaran}`);
  return baris.map((x) => JSON.parse(x));
}

function seedToko(db) {
  sql(db, `insert into auth.users (id) values ('11111111-1111-4111-8111-111111111111');
    update public.toko set nama = 'Toko Uji', slug = 'toko-uji', minimal_hari_pesan = 1;`);
}

function nilaiProduk(db) {
  return JSON.parse(sql(db, "select json_object_agg(nama, satuan order by nama)::text from public.produk"));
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
    "-o", `-p ${port} -h 127.0.0.1${process.platform === "win32" ? "" : ` -k ${sementara}`}`, "-w", "start"], { ...opsi, stdio: "ignore" });
  psql("postgres", lingkungan);

  sql("postgres", "create database tpl14;");
  psql("tpl14", tanpaRole);
  for (const n of namaMigrasi.filter((x) => x <= batas14)) file("tpl14", join(folderMigrasi, n));

  // 1. Skema bersih mengikuti migrasi 15.
  clone("uji_kolom_baru");
  file("uji_kolom_baru", migrasi15);
  pastikanSatuan("uji_kolom_baru", "kolom baru");
  seedToko("uji_kolom_baru");
  const awal = sql("uji_kolom_baru", `insert into public.produk (toko_id, nama, harga, cara_jual, stok)
    select id, 'Kue Awal', 10000, 'siap', 1 from public.toko limit 1 returning char_length(satuan);`);
  assert.equal(awal, "0");
  assert.match(psql("uji_kolom_baru", `insert into public.produk (toko_id, nama, harga, cara_jual, satuan)
    select id, 'Kue Null', 10000, 'siap', null from public.toko limit 1;`, { bolehGagal: true }),
    /null value in column "satuan"|23502/);

  // 2. Kolom manual nullable + data lama, lalu migrasi 15 dan pemulihan opsional.
  clone("uji_manual");
  sql("uji_manual", "alter table public.produk add column satuan text;");
  seedToko("uji_manual");
  const panjang = "satuan yang lebih dari dua puluh karakter";
  sql("uji_manual", `
    insert into public.produk (toko_id, nama, harga, cara_jual, stok, satuan)
    select id, 'Kue Null', 10000, 'siap', 1, null from public.toko limit 1;
    insert into public.produk (toko_id, nama, harga, cara_jual, stok, satuan)
    select id, 'Kue Kosong', 10000, 'siap', 1, '' from public.toko limit 1;
    insert into public.produk (toko_id, nama, harga, cara_jual, stok, satuan)
    select id, 'Kue Valid', 10000, 'siap', 1, 'per lusin' from public.toko limit 1;
    insert into public.produk (toko_id, nama, harga, cara_jual, stok, satuan)
    select id, 'Kue Panjang', 10000, 'siap', 1, '${panjang}' from public.toko limit 1;
  `);
  assert.equal(infoSatuan("uji_manual").nullable, "YES");
  assert.equal(infoSatuan("uji_manual").cek, null);
  file("uji_manual", migrasi15);
  assert.equal(infoSatuan("uji_manual").nullable, "YES", "15 seharusnya tidak memperbaiki kolom manual");
  assert.equal(infoSatuan("uji_manual").cek, null, "15 seharusnya tidak menambah check kolom manual");
  const tanpa15 = JSON.parse(sql("uji_manual", `with dibuat as (
      insert into public.produk (toko_id, nama, harga, cara_jual)
      select id, 'Kue Tanpa', 10000, 'siap' from public.toko limit 1 returning satuan
    )
    select json_build_object('nilai', satuan)::text from dibuat;`));
  assert.deepEqual(tanpa15, { nilai: null });

  const sebelum = nilaiProduk("uji_manual");
  assert.match(psql("uji_manual", readFileSync(pemulihan, "utf8"), { bolehGagal: true }), /Satuan melebihi 20/);
  assert.deepEqual(nilaiProduk("uji_manual"), sebelum);
  assert.equal(infoSatuan("uji_manual").nullable, "YES");
  // Simulasikan koreksi eksplisit oleh pemilik, tanpa memotong nilai otomatis.
  sql("uji_manual", "update public.produk set satuan = 'kotak' where nama = 'Kue Panjang';");
  file("uji_manual", pemulihan);
  pastikanSatuan("uji_manual", "manual + pemulihan");
  const lama = nilaiProduk("uji_manual");
  assert.deepEqual(lama, {
    "Kue Kosong": "",
    "Kue Null": "",
    "Kue Panjang": "kotak",
    "Kue Valid": "per lusin",
    "Kue Tanpa": "",
  });

  const bawaan = JSON.parse(sql("uji_manual", `with dibuat as (
      insert into public.produk (toko_id, nama, harga, cara_jual, stok)
      select id, 'Kue Bawaan', 10000, 'siap', 1 from public.toko limit 1 returning satuan
    )
    select json_build_object('panjang', char_length(satuan), 'nilai', satuan)::text from dibuat;`));
  assert.deepEqual(bawaan, { panjang: 0, nilai: "" });
  assert.match(psql("uji_manual", `insert into public.produk (toko_id, nama, harga, cara_jual, satuan)
    select id, 'Kue Null Baru', 10000, 'siap', null from public.toko limit 1;`, { bolehGagal: true }),
    /null value in column "satuan"|23502/);
  assert.match(psql("uji_manual", `insert into public.produk (toko_id, nama, harga, cara_jual, satuan)
    select id, 'Kue Terlalu Panjang', 10000, 'siap', repeat('x', 21) from public.toko limit 1;`, { bolehGagal: true }),
    /produk_satuan_pendek|23514/);
  const pas20 = sql("uji_manual", `insert into public.produk (toko_id, nama, harga, cara_jual, satuan)
    select id, 'Kue Pas 20', 10000, 'siap', repeat('y', 20) from public.toko limit 1 returning char_length(satuan);`);
  assert.equal(pas20, "20");
  file("uji_manual", pemulihan);
  pastikanSatuan("uji_manual", "manual + pemulihan ulang");
  assert.deepEqual(nilaiProduk("uji_manual"), {
    "Kue Kosong": "",
    "Kue Null": "",
    "Kue Panjang": "kotak",
    "Kue Valid": "per lusin",
    "Kue Tanpa": "",
    "Kue Bawaan": "",
    "Kue Pas 20": "y".repeat(20),
  });

  // 3. Kolom manual bertipe varchar dan punya default lama.
  clone("uji_varchar");
  sql("uji_varchar", "alter table public.produk add column satuan varchar(50) default 'pcs';");
  seedToko("uji_varchar");
  sql("uji_varchar", `insert into public.produk (toko_id, nama, harga, cara_jual, stok, satuan)
    select id, 'Kue Varchar', 10000, 'siap', 1, '${panjang}' from public.toko limit 1;`);
  file("uji_varchar", migrasi15);
  assert.equal(infoSatuan("uji_varchar").tipe, "character varying");
  assert.match(psql("uji_varchar", readFileSync(pemulihan, "utf8"), { bolehGagal: true }), /Satuan melebihi 20/);
  assert.equal(nilaiProduk("uji_varchar")["Kue Varchar"], panjang);
  assert.equal(infoSatuan("uji_varchar").tipe, "character varying");
  sql("uji_varchar", "update public.produk set satuan = 'kotak' where nama = 'Kue Varchar';");
  file("uji_varchar", pemulihan);
  pastikanSatuan("uji_varchar", "varchar + pemulihan");
  assert.equal(nilaiProduk("uji_varchar")["Kue Varchar"], "kotak");

  // 4. Fungsi hapus toko v2 dapat diulang dan menghapus data draft anak.
  clone("uji_hapus");
  file("uji_hapus", migrasi14);
  const hak = JSON.parse(sql("uji_hapus", `select json_build_object(
    'server', has_function_privilege('service_role', 'public.hapus_toko_permanen(uuid)', 'EXECUTE'),
    'auth', has_function_privilege('authenticated', 'public.hapus_toko_permanen(uuid)', 'EXECUTE'),
    'anon', has_function_privilege('anon', 'public.hapus_toko_permanen(uuid)', 'EXECUTE'),
    'sumber', (select prosrc from pg_proc where oid = 'public.hapus_toko_permanen(uuid)'::regprocedure)
  )::text`));
  assert.equal(hak.server, true);
  assert.equal(hak.auth, false);
  assert.equal(hak.anon, false);
  assert.match(hak.sumber, /menunggu_bukti/);
  assert.match(hak.sumber, /app\.revisi_pesanan/);
  seedToko("uji_hapus");
  sql("uji_hapus", `
    insert into public.produk (toko_id, nama, harga, cara_jual, stok)
    select id, 'Bolu', 10000, 'siap', 5 from public.toko limit 1;
    insert into public.pelanggan (toko_id, kanal, id_kanal, nama)
    select id, 'web', 'tamu-uji', 'Tamu' from public.toko limit 1;
    insert into public.pesanan (toko_id, pelanggan_id, tanggal_ambil, total)
    select t.id, c.id, current_date + 2, 10000 from public.toko t join public.pelanggan c on c.toko_id = t.id limit 1;
    insert into public.pesanan_item (pesanan_id, produk_id, jumlah, detail)
    select p.id, b.id, 1, '{}'::jsonb from public.pesanan p join public.produk b on b.toko_id = p.toko_id limit 1;
    insert into private.preferensi_push (toko_id, perangkat_id) select id, gen_random_uuid() from public.toko limit 1;
    insert into public.langganan_notifikasi (toko_id, endpoint, p256dh, auth, perangkat_id, aktif)
    select id, 'https://contoh.invalid/push', 'p', 'a', gen_random_uuid(), true from public.toko limit 1;
  `);
  const hasil = JSON.parse(sql("uji_hapus", `begin;
    set local role service_role;
    select public.hapus_toko_permanen((select id from public.toko limit 1))::text;
    reset role;
    select json_build_object(
      'toko', (select count(*) from public.toko),
      'produk', (select count(*) from public.produk),
      'pelanggan', (select count(*) from public.pelanggan),
      'pesanan', (select count(*) from public.pesanan),
      'item', (select count(*) from public.pesanan_item),
      'preferensi', (select count(*) from private.preferensi_push),
      'langganan', (select count(*) from public.langganan_notifikasi)
    )::text;
    rollback;`).split(/\r?\n/).filter(Boolean).at(-1));
  assert.equal(hasil.toko, 0);
  assert.equal(hasil.produk, 0);
  assert.equal(hasil.pelanggan, 0);
  assert.equal(hasil.pesanan, 0);
  assert.equal(hasil.item, 0);
  assert.equal(hasil.preferensi, 0);
  assert.equal(hasil.langganan, 0);

  // 5. Audit read-only harus berjalan sebelum dan sesudah pemulihan tanpa mengubah riwayat CLI.
  const bacaAudit = (db) => Object.fromEntries(audit(db).map((x) => [x.bagian, x]));
  clone("uji_audit");
  const [riwayatPra, objekPra] = audit("uji_audit");
  assert.equal(riwayatPra.riwayat_tabel_ada, false);
  assert.equal(riwayatPra.versi_14_tercatat, false);
  assert.equal(riwayatPra.versi_15_tercatat, false);
  assert.equal(riwayatPra.versi_16_tercatat, false);
  assert.equal(riwayatPra.riwayat_terbaca, null);
  assert.deepEqual(objekPra.tabel_public_tanpa_rls, []);
  assert.deepEqual(objekPra.tabel_public_hak_anon, []);
  assert.deepEqual(objekPra.tabel_public_hak_auth_aneh, []);
  sql("uji_audit", `create schema supabase_migrations;
    create table supabase_migrations.schema_migrations (version text primary key, statements text[], name text);
    insert into supabase_migrations.schema_migrations (version) values
      ('20270114000000'), ('20270115000000');`);
  const audit0 = bacaAudit("uji_audit");
  assert.equal(audit0.riwayat.riwayat_tabel_ada, true);
  assert.equal(audit0.riwayat.versi_15_tercatat, true);
  assert.equal(audit0.riwayat.versi_16_tercatat, false);
  assert.deepEqual(audit0.objek.tabel_hilang, []);
  assert.deepEqual(audit0.objek.tabel_public_tanpa_rls, []);
  assert.deepEqual(audit0.objek.tabel_public_hak_anon, []);
  assert.deepEqual(audit0.objek.tabel_public_hak_auth_aneh, []);
  assert.ok(audit0.objek.kolom_kritis_hilang.includes("public.produk.satuan"));
  assert.deepEqual(audit0.objek.fungsi_public_hilang, []);
  const hapusAudit = Object.fromEntries(audit0.fungsi_hapus.rincian.map((x) => [x.fungsi, x]));
  assert.equal(hapusAudit.hapus_toko_permanen.ada, true);
  assert.equal(hapusAudit.hapus_toko_permanen.service_role, true);
  assert.equal(hapusAudit.hapus_toko_permanen.authenticated, false);
  assert.equal(hapusAudit.hapus_toko_permanen.anon, false);
  assert.equal(hapusAudit.hapus_toko_permanen.cek_refund_menunggu_bukti, true);
  assert.equal(hapusAudit.hapus_toko_permanen.pakai_izin_revisi_pesanan, true);
  assert.equal(audit0.satuan.ada, false);
  assert.equal(audit0.satuan.data, null);

  file("uji_audit", pemulihan);
  const audit1 = bacaAudit("uji_audit");
  assert.equal(audit1.riwayat.versi_16_tercatat, false);
  assert.deepEqual(audit1.objek.kolom_kritis_hilang, []);
  assert.equal(audit1.satuan.ada, true);
  assert.equal(audit1.satuan.tipe, "text");
  assert.equal(audit1.satuan.nullable, "NO");
  assert.equal(audit1.satuan.default, "''::text");
  assert.equal(audit1.satuan.constraint_satuan.length, 1);
  assert.match(audit1.satuan.constraint_satuan[0].definisi, /char_length\(satuan\) <= 20/);
  assert.equal(audit1.satuan.constraint_satuan[0].tervalidasi, true);

  console.log("Lulus uji Phase 4.1: kolom hilang, kolom manual text/varchar, data lama, default/check/NOT NULL, pengulangan, hapus toko v2, dan audit SQL.");
} finally {
  if (existsSync(join(data, "postmaster.pid"))) {
    try { execFileSync(prog("pg_ctl"), ["-D", data, "-m", "fast", "-w", "stop"], opsi); } catch {}
  }
  rmSync(sementara, { recursive: true, force: true, maxRetries: 3 });
}
