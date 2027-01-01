import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as jeda } from "node:timers/promises";

const folder = import.meta.dirname;
const folderMigrasi = resolve(folder, "../migrations");
// Harness ini menguji kontrak lama; rantai migrasi dipin sebelum migrasi v2.
const rantaiDasar = ["20261231060000_jagalapak.sql", "20270101000000_instagram.sql"];
const migrasi = readdirSync(folderMigrasi)
  .filter((nama) => rantaiDasar.includes(nama))
  .sort()
  .map((nama) => join(folderMigrasi, nama));
assert.equal(migrasi.length, rantaiDasar.length, "rantai dasar tidak lengkap");
const program = (nama) => join(process.env.PG_BIN ?? "", nama);
const sementara = mkdtempSync(join(tmpdir(), "kuelola-uji-"));
const data = join(sementara, "pg");
const sandi = join(sementara, "pw");
const env = { ...process.env };
for (const k of Object.keys(env)) if (k.startsWith("PG")) delete env[k];
env.PGPASSWORD = randomBytes(32).toString("hex");
const opsi = { env, encoding: "utf8", windowsHide: true, timeout: 30000 };
const psql = ["-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-U", "postgres", "-d", "postgres"];
const sql = (input) => execFileSync(program("psql"), psql, { ...opsi, input, stdio: "pipe" }).trim();
const muat = (file) => sql(readFileSync(file, "utf8"));

function cekKontrak() {
  const kontrak = readFileSync(resolve(folder, "../../docs/kontrak.md"), "utf8").split("## Tabel")[1].split("## Akses database")[0];
  const kolom = [];
  for (const bagian of kontrak.split("### `").slice(1)) {
    const tabel = bagian.split("`")[0];
    for (const [, nama, tipe, opsional] of bagian.matchAll(/^\| `(\w+)` \| ([\w\[\]]+)(, null)? \|/gm)) {
      const tipeSql = { integer: "int4", boolean: "bool", "text[]": "_text" }[tipe] ?? tipe;
      kolom.push([tabel, nama, tipeSql, opsional ? "YES" : "NO"].join("|"));
    }
  }
  const aktual = sql(`select table_name,column_name,udt_name,is_nullable from information_schema.columns
    where table_schema='public' order by table_name,ordinal_position`).split(/\r?\n/);
  assert.equal(kolom.length, 84);
  assert.deepEqual(aktual, kolom.sort((a, b) => a.split("|")[0].localeCompare(b.split("|")[0], "en")));
  console.log("Kontrak: 10 tabel, urutan, tipe dan NULL untuk 84 kolom cocok.");
}

// Tahan COMMIT pertama sampai PostgreSQL sendiri melaporkan sesi kedua menunggu kunci.
function koneksi(nama, perintah) {
  const anak = spawn(program("psql"), psql, {
    windowsHide: true, env: { ...env, PGAPPNAME: nama }, timeout: 20000,
  });
  let hasil = "";
  let galat = "";
  anak.stdout.on("data", (x) => { hasil += x; });
  anak.stderr.on("data", (x) => { galat += x; });
  const selesai = new Promise((ok, gagal) => {
    anak.on("error", gagal);
    anak.on("close", (kode) => ok({ kode, hasil: hasil.trim(), galat }));
  });
  anak.stdin.write(`begin; set local role service_role; ${perintah};\n`);
  return { anak, selesai };
}

async function tunggu(nama, syarat) {
  const batas = Date.now() + 8000;
  while (Date.now() < batas) {
    if (sql(`select exists(select 1 from pg_stat_activity where application_name='${nama}' and ${syarat})`) === "t") return;
    await jeda(50);
  }
  throw new Error(`Sesi ${nama} tidak mencapai kondisi ${syarat}`);
}

async function bersamaan(pertama, kedua, galat) {
  const satu = koneksi("uji_satu", pertama);
  let dua;
  try {
    await tunggu("uji_satu", "state='idle in transaction' and query like 'select %'");
    dua = koneksi("uji_dua", kedua);
    dua.anak.stdin.end("commit;\n");
    await tunggu("uji_dua", "wait_event_type='Lock'");
    satu.anak.stdin.end("commit;\n");
    const [a, b] = await Promise.all([satu.selesai, dua.selesai]);
    assert.equal(a.kode, 0, a.galat);
    if (galat) {
      assert.equal(b.kode, 3);
      assert.ok(b.galat.includes(galat), b.galat);
    } else {
      assert.equal(b.kode, 0, b.galat);
      return [a.hasil, b.hasil];
    }
  } finally {
    satu.anak.kill();
    dua?.anak.kill();
  }
}

async function cekBersamaan() {
  muat(join(folder, "bersamaan.sql"));
  const terima = (n) => `select public.setujui_pesanan(toko_id,id) from public.pesanan where catatan='paralel-${n}'`;
  const stok = () => Number(sql("select stok from produk where nama='Siap paralel'"));
  await bersamaan(terima(1), terima(1), "status_tidak_sesuai");
  assert.equal(stok(), 2);
  await bersamaan(terima(2), terima(3), "tanggal_penuh");
  assert.equal(stok(), 1);
  assert.equal(sql("select status from pesanan where catatan='paralel-3'"), "menunggu");
  assert.throws(() => sql("set role service_role; " + terima(4) + ";"), /stok_kurang/);
  assert.equal(stok(), 1);
  const kuota = "select public.pakai_kuota('bersamaan',1,60)";
  assert.deepEqual(await bersamaan(kuota, kuota), ["t", "f"]);
  const draf = (jumlah) => `select private.simpan_draf(c.toko_id,c.id,current_date+8,'draf paralel',
    jsonb_build_array(jsonb_build_object('produk_id',p.id,'jumlah',${jumlah})))
    from pelanggan c join produk p using(toko_id)
    where c.id_kanal='paralel-1' and p.nama='Bolu'`;
  const [lama, baru] = await bersamaan(draf(1), draf(2));
  assert.ok(lama && lama === baru);
  assert.equal(sql(`select p.total,i.jumlah from pesanan p join pesanan_item i on i.pesanan_id=p.id
                   where p.catatan='draf paralel'`), "200|2");
  console.log("Lulus dua sesi: satu persetujuan, satu slot, stok agregat, kuota dan draf atomik.");
}

async function portKosong() {
  const socket = createServer();
  await new Promise((ok, gagal) => socket.once("error", gagal).listen(0, "127.0.0.1", ok));
  const port = socket.address().port;
  await new Promise((ok) => socket.close(ok));
  return port;
}

try {
  const port = await portKosong();
  psql.push("-p", String(port));
  writeFileSync(sandi, env.PGPASSWORD, { mode: 0o600 });
  execFileSync(program("initdb"), ["-D", data, "-U", "postgres", "-A", "scram-sha-256",
    "--pwfile=" + sandi, "--locale=C", "-E", "UTF8", "--no-sync"], opsi);
  unlinkSync(sandi);
  execFileSync(program("pg_ctl"), ["-D", data, "-l", join(sementara, "postgres.log"),
    "-o", `-p ${port} -h 127.0.0.1 -c wal_level=logical`, "-w", "start"], { ...opsi, stdio: "ignore" });
  muat(join(folder, "lingkungan.sql"));
  migrasi.forEach(muat);
  cekKontrak();
  assert.equal(muat(resolve(folder, "../verifikasi.sql")), "t|t|t|t|t|t|t");
  muat(join(folder, "aturan.sql"));
  console.log("Lulus: izin, isolasi dua toko, status, draf, stok, jadwal, kuota, Storage dan Realtime.");
  await cekBersamaan();
  if (process.env.POSTGREST_BIN) {
    const { cekRelasi } = await import("./relasi.mjs");
    await cekRelasi(sql, port, await portKosong());
  } else console.log("Uji HTTP dilewati. Isi POSTGREST_BIN untuk menjalankannya.");
} finally {
  if (existsSync(join(data, "postmaster.pid"))) {
    execFileSync(program("pg_ctl"), ["-D", data, "-m", "fast", "-w", "stop"], opsi);
  }
  rmSync(sementara, { recursive: true, force: true, maxRetries: 3 });
}
