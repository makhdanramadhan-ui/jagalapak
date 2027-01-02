import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const akar = join(dirname(fileURLToPath(import.meta.url)), "../..");
const folderMigrasi = join(akar, "supabase/migrations");
const binPg = process.env.PG_BIN || (process.platform === "win32" ? "C:/Program Files/PostgreSQL/18/bin" : "");
const prog = (nama) => (binPg ? join(binPg, nama) : nama);
const sementara = mkdtempSync(join(tmpdir(), "kuelola-fase62-"));
const data = join(sementara, "pg");
const log = join(sementara, "postgres.log");
const port = String(47200 + Math.floor(Math.random() * 500));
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
const rpc = (panggilan) => psql(`begin;\nset local role service_role;\nselect (${panggilan})::text;\ncommit;`);

try {
  execFileSync(prog("initdb"), ["-D", data, "-U", "postgres", "-A", "trust", "--encoding=UTF8", "--locale=C"], {
    ...opsi,
    stdio: "ignore",
  });
  execFileSync(
    prog("pg_ctl"),
    ["-D", data, "-l", log, "-o", `-p ${port} -h 127.0.0.1 -k "${sementara}"`, "-w", "start"],
    { ...opsi, stdio: "ignore" },
  );

  sql(readFileSync(join(akar, "supabase/uji/lingkungan.sql"), "utf8"));
  for (const f of readdirSync(folderMigrasi).sort()) sql(readFileSync(join(folderMigrasi, f), "utf8"));

  const uid1 = "11111111-1111-1111-1111-111111111111";
  const uid2 = "22222222-2222-2222-2222-222222222222";
  const { t1, t2, cA, cB } = JSON.parse(sql(`
    insert into auth.users (id) values ('${uid1}'), ('${uid2}') on conflict do nothing;
    with x as (select id from public.toko where pemilik_id = '${uid1}'),
    y as (select id from public.toko where pemilik_id = '${uid2}'),
    a as (insert into public.pelanggan (toko_id, kanal, id_kanal, nama) select id, 'web', 'a', 'Pembeli A' from x returning id),
    b as (insert into public.pelanggan (toko_id, kanal, id_kanal, nama) select id, 'web', 'b', 'Pembeli B' from y returning id)
    select json_build_object('t1', x.id, 't2', y.id, 'cA', a.id, 'cB', b.id) from x, y, a, b;
  `));

  // 1. simpan_pesan_web_v3: kunci+isi sama -> baru=false; kunci+isi beda -> kunci_berbeda; lintas sesi terisolasi.
  const k1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const r1 = JSON.parse(rpc(`public.simpan_pesan_web_v3('${t1}', '${cA}', 'Halo mau pesan', '${k1}', 'sidik-1', 'web:chat', false, null)`));
  assert.equal(r1.baru, true);
  const r1Ulang = JSON.parse(rpc(`public.simpan_pesan_web_v3('${t1}', '${cA}', 'Halo mau pesan', '${k1}', 'sidik-1', 'web:chat', false, null)`));
  assert.equal(r1Ulang.baru, false);
  assert.equal(r1Ulang.id, r1.id);

  assert.throws(
    () => rpc(`public.simpan_pesan_web_v3('${t1}', '${cA}', 'Pesan beda', '${k1}', 'sidik-2', 'web:chat', false, null)`),
    /kunci_berbeda/,
  );

  // Kunci sama di sesi/toko berbeda tidak membaca hasil sesi lain.
  const rB = JSON.parse(rpc(`public.simpan_pesan_web_v3('${t2}', '${cB}', 'Pesan B', '${k1}', 'sidik-2', 'web:chat', false, null)`));
  assert.equal(rB.baru, true);
  assert.notEqual(rB.id, r1.id);

  // 2. kirim_balasan_v3: satu transaksi menutup percakapan + antrekan pekerjaan; idempoten & tolak kunci_berbeda.
  const kb1 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const b1 = JSON.parse(rpc(`public.kirim_balasan_v3('${t1}', '${cA}', 'Bisa Kak, tersedia', '${kb1}')`));
  assert.equal(b1.baru, true);
  assert.equal(sql(`select mode_percakapan from public.pelanggan where id = '${cA}'`), "manual");
  assert.equal(sql(`select count(*) from private.pekerjaan where toko_id = '${t1}' and jenis = 'kirim_balasan'`), "1");

  const b1Ulang = JSON.parse(rpc(`public.kirim_balasan_v3('${t1}', '${cA}', 'Bisa Kak, tersedia', '${kb1}')`));
  assert.equal(b1Ulang.baru, false);
  assert.equal(b1Ulang.pekerjaan_id, b1.pekerjaan_id);
  assert.equal(sql(`select count(*) from private.pekerjaan where toko_id = '${t1}' and jenis = 'kirim_balasan'`), "1");

  assert.throws(
    () => rpc(`public.kirim_balasan_v3('${t1}', '${cA}', 'Isi beda', '${kb1}')`),
    /kunci_berbeda/,
  );

  // 3. Dua pekerja bersamaan: pekerja 1 mengklaim, pekerja 2 mendapat {}.
  const klaim1 = JSON.parse(rpc(`public.klaim_kiriman_v2()`));
  assert.equal(klaim1.id, b1.pekerjaan_id);
  assert.equal(klaim1.jenis, "kirim_balasan");
  const klaim2 = JSON.parse(rpc(`public.klaim_kiriman_v2()`));
  assert.deepEqual(klaim2, {});

  // 4. Sewa habis saat berjalan (putus setelah klaim/kirim): tidak kirim ulang membabi buta -> perlu_cek + notifikasi.
  sql(`update private.pekerjaan set dikunci_sampai = now() - interval '1 second' where id = '${b1.pekerjaan_id}'`);
  const klaimLagi = JSON.parse(rpc(`public.klaim_kiriman_v2()`));
  assert.deepEqual(klaimLagi, {});
  assert.equal(sql(`select status || ':' || galat from private.pekerjaan where id = '${b1.pekerjaan_id}'`), "perlu_cek:tak_pasti");
  assert.equal(sql(`select count(*) from public.notifikasi where toko_id = '${t1}' and kategori = 'kirim_balasan_periksa'`), "1");

  // 5. Balasan baru sukses untuk kanal web mencatat tepat satu pesan keluar.
  const kb2 = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const b2 = JSON.parse(rpc(`public.kirim_balasan_v3('${t1}', '${cA}', 'Siap dikirim', '${kb2}')`));
  const klaimB2 = JSON.parse(rpc(`public.klaim_kiriman_v2()`));
  assert.equal(klaimB2.id, b2.pekerjaan_id);
  const hasilB2 = JSON.parse(rpc(`public.hasil_kiriman_v2('${t1}', '${klaimB2.id}', '${klaimB2.sewa}', 'sukses', 'Siap dikirim', null, null, null)`));
  assert.equal(hasilB2.dicatat, true);
  assert.equal(hasilB2.status, "berhasil");
  assert.equal(sql(`select count(*) from public.pesan where pelanggan_id = '${cA}' and arah = 'keluar' and isi = 'Siap dikirim'`), "1");

  console.log("Lulus uji PostgreSQL Phase 6.2 (idempotensi chat web, antrean balasan, dua pekerja, dan tak_pasti).");
} finally {
  if (existsSync(join(data, "postmaster.pid"))) {
    try { execFileSync(prog("pg_ctl"), ["-D", data, "-m", "immediate", "-w", "stop"], { ...opsi, stdio: "ignore" }); } catch {}
  }
  rmSync(sementara, { recursive: true, force: true, maxRetries: 3 });
}
