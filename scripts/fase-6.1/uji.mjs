// Uji PostgreSQL Phase 6.1: pengambilalihan percakapan penjual (2 pelanggan, 2 toko, 30 menit / 2 menit uji, urutan DB).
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
const sementara = mkdtempSync(join(tmpdir(), "kuelola-fase-6-1-"));
const data = join(sementara, "pg");
const sandi = join(sementara, "pw");
const env = { ...process.env };
for (const k of Object.keys(env)) if (k.startsWith("PG")) delete env[k];
env.PGPASSWORD = randomBytes(32).toString("hex");
const opsi = { env, encoding: "utf8", windowsHide: true, timeout: 60000 };
let port;

function psql(input) {
  return execFileSync(
    prog("psql"),
    ["-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-p", String(port), "-U", "postgres", "-d", "postgres"],
    { ...opsi, input, stdio: "pipe" },
  ).trim();
}
const sql = (teks) => psql(teks);
const rpc = (teks) => psql(`begin; set local role service_role; select (${teks})::text; commit;`);

try {
  const socket = createServer();
  await new Promise((ok, err) => socket.once("error", err).listen(0, "127.0.0.1", ok));
  port = socket.address().port;
  await new Promise((ok) => socket.close(ok));

  writeFileSync(sandi, env.PGPASSWORD, { mode: 0o600 });
  execFileSync(prog("initdb"), ["-D", data, "-U", "postgres", "-A", "scram-sha-256", "--pwfile=" + sandi,
    "--locale=C", "-E", "UTF8", "--no-sync"], opsi);
  unlinkSync(sandi);
  execFileSync(prog("pg_ctl"), ["-D", data, "-l", join(sementara, "postgres.log"),
    "-o", `-p ${port} -h 127.0.0.1${process.platform === "win32" ? "" : ` -k ${sementara}`}`, "-w", "start"],
    { ...opsi, stdio: "ignore" });

  sql(readFileSync(join(akar, "supabase/uji/lingkungan.sql"), "utf8"));
  for (const f of readdirSync(folderMigrasi).sort()) sql(readFileSync(join(folderMigrasi, f), "utf8"));

  const uid1 = "11111111-1111-1111-1111-111111111111";
  const uid2 = "22222222-2222-2222-2222-222222222222";
  const { t1, cA, cB, cUji } = JSON.parse(sql(`
    insert into auth.users (id) values ('${uid1}'), ('${uid2}') on conflict do nothing;
    with x as (select id from public.toko where pemilik_id = '${uid1}'),
    y as (select id from public.toko where pemilik_id = '${uid2}'),
    a as (insert into public.pelanggan (toko_id, kanal, id_kanal, nama) select id, 'web', 'a', 'Pembeli A' from x returning id),
    b as (insert into public.pelanggan (toko_id, kanal, id_kanal, nama) select id, 'web', 'b', 'Pembeli B' from y returning id),
    u as (insert into public.pelanggan (toko_id, kanal, id_kanal, nama) select id, 'uji', 'u', 'Uji' from x returning id)
    select json_build_object('t1', x.id, 't2', y.id, 'cA', a.id, 'cB', b.id, 'cUji', u.id) from x, y, a, b, u;
  `));

  // 1. Ekalasi A -> menunggu_penjual, AI diam; B tetap aktif (true).
  rpc(`public.catat_perlu_dibalas_v3('${cA}')`);
  assert.equal(sql(`select mode_percakapan from public.pelanggan where id = '${cA}'`), "menunggu_penjual");
  assert.equal(rpc(`public.boleh_balas_ai_v3('${cA}')`), "false");
  assert.equal(rpc(`public.boleh_balas_ai_v3('${cB}')`), "true");

  // 2. Penjual membalas A -> manual 30 menit; balasan kedua memperpanjang manual_sampai.
  rpc(`public.tutup_percakapan_v3('${t1}', '${cA}')`);
  const m1 = sql(`select extract(epoch from (manual_sampai - balasan_penjual_pada))::int from public.pelanggan where id = '${cA}'`);
  assert.equal(m1, "1800");
  assert.equal(rpc(`public.boleh_balas_ai_v3('${cA}')`), "false");
  const batas1 = sql(`select manual_sampai from public.pelanggan where id = '${cA}'`);
  await new Promise((r) => setTimeout(r, 50));
  rpc(`public.tutup_percakapan_v3('${t1}', '${cA}')`);
  const batas2 = sql(`select manual_sampai > '${batas1}'::timestamptz from public.pelanggan where id = '${cA}'`);
  assert.equal(batas2, "t");

  // 3. Kanal uji memakai 2 menit (120 detik); setelah waktu berakhir AI kembali aktif.
  rpc(`public.tutup_percakapan_v3('${t1}', '${cUji}')`);
  const mUji = sql(`select extract(epoch from (manual_sampai - balasan_penjual_pada))::int from public.pelanggan where id = '${cUji}'`);
  assert.equal(mUji, "120");
  sql(`update public.pelanggan set manual_sampai = now() - interval '1 second' where id = '${cA}'`);
  assert.equal(rpc(`public.boleh_balas_ai_v3('${cA}')`), "true");
  assert.equal(sql(`select mode_percakapan from public.pelanggan where id = '${cA}'`), "ai");

  // 4. Trigger pesan_terakhir_pada memperbarui urutan DB.
  sql(`insert into public.pesan (toko_id, pelanggan_id, arah, isi, status_kirim) values ('${t1}', '${cA}', 'masuk', 'foto', 'diterima')`);
  assert.equal(sql(`select pesan_terakhir_pada is not null from public.pelanggan where id = '${cA}'`), "t");

  console.log("Lulus uji PostgreSQL Phase 6.1 (pengambilalihan penjual, 30 menit/2 menit, dan urutan DB).");
} finally {
  if (existsSync(join(data, "postmaster.pid"))) {
    try { execFileSync(prog("pg_ctl"), ["-D", data, "-m", "immediate", "-w", "stop"], { ...opsi, stdio: "ignore" }); } catch {}
  }
  rmSync(sementara, { recursive: true, force: true, maxRetries: 3 });
}
