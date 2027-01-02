import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const akar = join(dirname(fileURLToPath(import.meta.url)), "../..");
const folderMigrasi = join(akar, "supabase/migrations");
const binPg = process.env.PG_BIN || (process.platform === "win32" ? "C:/Program Files/PostgreSQL/18/bin" : "");
const prog = (nama) => (binPg ? join(binPg, nama) : nama);
const sementara = mkdtempSync(join(tmpdir(), "kuelola-fase65-"));
const data = join(sementara, "pg");
const log = join(sementara, "postgres.log");
const socket = createServer();
await new Promise((ok, err) => socket.once("error", err).listen(0, "127.0.0.1", ok));
const port = String(socket.address().port);
await new Promise((ok) => socket.close(ok));
const opsi = {
  encoding: "utf8",
  env: { ...process.env, LC_ALL: "C", PGPASSWORD: "uji" },
};

const psql = (input) =>
  execFileSync(prog("psql"), ["-h", "127.0.0.1", "-p", port, "-U", "postgres", "-d", "postgres", "-X", "-q", "-t", "-A", "-v", "ON_ERROR_STOP=1"], {
    ...opsi,
    input,
  }).trim();

const sql = (pernyataan) => psql(`begin;\n${pernyataan};\ncommit;`);

try {
  execFileSync(prog("initdb"), ["-D", data, "-U", "postgres", "-A", "trust", "--encoding=UTF8", "--locale=C"], {
    ...opsi,
    stdio: "ignore",
  });
  execFileSync(
    prog("pg_ctl"),
    ["-D", data, "-l", log, "-o", `-p ${port} -h 127.0.0.1${process.platform === "win32" ? "" : ` -k ${sementara}`}`, "-w", "start"],
    { ...opsi, stdio: "ignore" },
  );

  sql(readFileSync(join(akar, "supabase/uji/lingkungan.sql"), "utf8"));
  for (const f of readdirSync(folderMigrasi).sort()) sql(readFileSync(join(folderMigrasi, f), "utf8"));

  const uid1 = "11111111-1111-1111-1111-111111111111";
  const uid2 = "22222222-2222-2222-2222-222222222222";
  const { t1, t2, c1, c2 } = JSON.parse(sql(`
    insert into auth.users (id) values ('${uid1}'), ('${uid2}') on conflict do nothing;
    with x as (select id from public.toko where pemilik_id = '${uid1}'),
    y as (select id from public.toko where pemilik_id = '${uid2}'),
    a as (insert into public.pelanggan (toko_id, kanal, id_kanal, nama) select id, 'whatsapp', '628111', 'Ani' from x returning id),
    b as (insert into public.pelanggan (toko_id, kanal, id_kanal, nama) select id, 'whatsapp', '628222', 'Budi' from y returning id)
    select json_build_object('t1', x.id, 't2', y.id, 'c1', a.id, 'c2', b.id) from x, y, a, b;
  `));

  // 1. Mutasi pada 23:59:59.999500 WIB tercakup dengan < hari-berikutnya, tidak tercakup dengan <= 23:59:59.999.
  const pId = sql(`
    with o as (
      insert into public.pesanan (toko_id, pelanggan_id, status, tanggal_ambil, cara_terima, total)
      values ('${t1}', '${c1}', 'draf', (clock_timestamp() at time zone 'Asia/Jakarta')::date + 1, 'ambil', 100000)
      returning id
    )
    insert into public.mutasi_penjualan (toko_id, pesanan_id, jenis, nilai, terjadi_pada)
    select '${t1}', id, 'penjualan', 100000, '2027-01-31T23:59:59.999500+07:00'::timestamptz from o
    returning pesanan_id;
  `);
  assert.equal(sql(`
    select count(*) from public.mutasi_penjualan
    where toko_id = '${t1}' and pesanan_id = '${pId}'
      and terjadi_pada >= '2027-01-31T00:00:00+07:00'::timestamptz
      and terjadi_pada <= '2027-01-31T23:59:59.999+07:00'::timestamptz
  `), "0");
  assert.equal(sql(`
    select count(*) from public.mutasi_penjualan
    where toko_id = '${t1}' and pesanan_id = '${pId}'
      and terjadi_pada >= '2027-01-31T00:00:00+07:00'::timestamptz
      and terjadi_pada < '2027-02-01T00:00:00+07:00'::timestamptz
  `), "1");

  // 2. Isolasi dua toko pada mutasi_penjualan.
  sql(`
    with o2 as (
      insert into public.pesanan (toko_id, pelanggan_id, status, tanggal_ambil, cara_terima, total)
      values ('${t2}', '${c2}', 'draf', (clock_timestamp() at time zone 'Asia/Jakarta')::date + 1, 'ambil', 75000)
      returning id
    )
    insert into public.mutasi_penjualan (toko_id, pesanan_id, jenis, nilai, terjadi_pada)
    select '${t2}', id, 'penjualan', 75000, '2027-01-31T10:00:00+07:00'::timestamptz from o2;
  `);
  assert.equal(sql(`select sum(nilai) from public.mutasi_penjualan where toko_id = '${t1}'`), "100000");
  assert.equal(sql(`select sum(nilai) from public.mutasi_penjualan where toko_id = '${t2}'`), "75000");

  console.log("Lulus uji PostgreSQL Phase 6.5 (batas 23:59:59.999500 WIB dan isolasi toko mutasi penjualan).");
} finally {
  if (existsSync(join(data, "postmaster.pid"))) {
    try { execFileSync(prog("pg_ctl"), ["-D", data, "-m", "immediate", "-w", "stop"], { ...opsi, stdio: "ignore" }); } catch {}
  }
  rmSync(sementara, { recursive: true, force: true, maxRetries: 3 });
}
