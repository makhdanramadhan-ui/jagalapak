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
const sementara = mkdtempSync(join(tmpdir(), "kuelola-fase64-"));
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
const rpc = (panggilan) => psql(`begin;\nset local role service_role;\nselect (${panggilan})::text;\ncommit;`);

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
  const { t1, t2, prod1, prod2, c1, cUji, c2 } = JSON.parse(sql(`
    insert into auth.users (id) values ('${uid1}'), ('${uid2}') on conflict do nothing;
    with x as (select id from public.toko where pemilik_id = '${uid1}'),
    y as (select id from public.toko where pemilik_id = '${uid2}'),
    p1 as (insert into public.produk (toko_id, nama, harga, cara_jual, stok, aktif) select id, 'Brownies', 50000, 'preorder', 0, true from x returning id),
    p2 as (insert into public.produk (toko_id, nama, harga, cara_jual, stok, aktif) select id, 'Bolu', 60000, 'siap', 10, true from x returning id),
    a as (insert into public.pelanggan (toko_id, kanal, id_kanal, nama) select id, 'whatsapp', '628111', 'Ani' from x returning id),
    u as (insert into public.pelanggan (toko_id, kanal, id_kanal, nama) select id, 'uji', 'u-1', 'Uji' from x returning id),
    b as (insert into public.pelanggan (toko_id, kanal, id_kanal, nama) select id, 'whatsapp', '628222', 'Budi' from y returning id)
    select json_build_object('t1', x.id, 't2', y.id, 'prod1', p1.id, 'prod2', p2.id, 'c1', a.id, 'cUji', u.id, 'c2', b.id)
    from x, y, p1, p2, a, u, b;
  `));

  sql(`
    insert into public.produk (toko_id, nama, harga, cara_jual, stok, aktif) values ('${t2}', 'Lapis', 70000, 'siap', 5, true);
    update public.toko
    set nama = 'Toko ' || substr(id::text, 1, 4),
        slug = 'toko-' || substr(id::text, 1, 8),
        minimal_hari_pesan = 1,
        hari_buka = '{1,2,3,4,5,6}',
        status = 'aktif'
    where id in ('${t1}', '${t2}');
  `);

  // Pilih 2 tanggal ke depan: satu hari kerja (bukan Minggu), satu hari Minggu.
  const tanggalBuka = sql(`
    select d::date::text
    from generate_series(
      (clock_timestamp() at time zone 'Asia/Jakarta')::date + 3,
      (clock_timestamp() at time zone 'Asia/Jakarta')::date + 10,
      interval '1 day'
    ) as d
    where extract(dow from d) <> 0
    limit 1
  `);
  const tanggalMinggu = sql(`
    select d::date::text
    from generate_series(
      (clock_timestamp() at time zone 'Asia/Jakarta')::date + 3,
      (clock_timestamp() at time zone 'Asia/Jakarta')::date + 10,
      interval '1 day'
    ) as d
    where extract(dow from d) = 0
    limit 1
  `);

  // Buat pesanan menunggu (ambil), diproses (antar), dan kanal uji pada tanggalBuka.
  const d1 = JSON.parse(rpc(`public.simpan_draf_v2('${t1}', '${c1}', 'agen', 'k-d1', '${tanggalBuka}'::date, '10:00', 'ambil', null, 'pesanan 1', jsonb_build_array(jsonb_build_object('produk_id', '${prod1}', 'jumlah', 1, 'detail', '{}'::jsonb)))`));
  rpc(`public.ajukan_pesanan_v2('${t1}', '${d1.id}', 'agen', 'k-a1', ${d1.versi})`);

  const d2 = JSON.parse(rpc(`public.simpan_draf_v2('${t1}', '${c1}', 'agen', 'k-d2', '${tanggalBuka}'::date, '13:00', 'antar', 'Jl. Melati 1', 'pesanan 2', jsonb_build_array(jsonb_build_object('produk_id', '${prod1}', 'jumlah', 1, 'detail', '{}'::jsonb), jsonb_build_object('produk_id', '${prod2}', 'jumlah', 1, 'detail', '{}'::jsonb)))`));
  const a2 = JSON.parse(rpc(`public.ajukan_pesanan_v2('${t1}', '${d2.id}', 'agen', 'k-a2', ${d2.versi})`));
  const s2 = JSON.parse(rpc(`public.setujui_pesanan_v2('${t1}', '${a2.id}', 'penjual', 'k-s2', ${a2.versi})`));
  sql(`update public.pesanan set status = 'diproses', versi = versi + 1 where id = '${s2.id}'`);

  const dUji = JSON.parse(rpc(`public.simpan_draf_v2('${t1}', '${cUji}', 'agen', 'k-du', '${tanggalBuka}'::date, '11:00', 'ambil', null, 'uji', jsonb_build_array(jsonb_build_object('produk_id', '${prod2}', 'jumlah', 1, 'detail', '{}'::jsonb)))`));
  rpc(`public.ajukan_pesanan_v2('${t1}', '${dUji.id}', 'agen', 'k-au', ${dUji.versi})`);

  // 1. Tutup tanggalBuka -> mengembalikan 2 pesanan nyata (menunggu/ambil & diproses/antar), kecualikan uji, dan tidak membatalkan pesanan lama.
  const tutup = JSON.parse(rpc(`public.simpan_tanggal_tutup_v3('${t1}', '${tanggalBuka}', 'Oven penuh')`));
  assert.equal(tutup.pesanan_terdampak.length, 2);
  assert.ok(tutup.pesanan_terdampak.every((p) => p.tautan === `/dashboard/pesanan/${p.id}`));
  assert.equal(sql(`select count(*) from public.pesanan where toko_id = '${t1}' and id in ('${d1.id}', '${d2.id}') and status in ('menunggu', 'diproses')`), "2");

  // 2. Pesanan baru pada tanggalBuka dan tanggalMinggu ditolak; toko t2 tetap bisa menerima tanggalBuka.
  assert.throws(
    () => rpc(`public.simpan_draf_v2('${t1}', '${c1}', 'agen', 'k-d3', '${tanggalBuka}'::date, '10:00', 'ambil', null, 'tutup', jsonb_build_array(jsonb_build_object('produk_id', '${prod2}', 'jumlah', 1, 'detail', '{}'::jsonb)))`),
    /tanggal_tutup/,
  );
  assert.throws(
    () => rpc(`public.simpan_draf_v2('${t1}', '${c1}', 'agen', 'k-d4', '${tanggalMinggu}'::date, '10:00', 'ambil', null, 'minggu', jsonb_build_array(jsonb_build_object('produk_id', '${prod2}', 'jumlah', 1, 'detail', '{}'::jsonb)))`),
    /tanggal_tutup/,
  );
  const prodT2 = sql(`select id from public.produk where toko_id = '${t2}' limit 1`);
  const dT2 = JSON.parse(rpc(`public.simpan_draf_v2('${t2}', '${c2}', 'agen', 'k-t2', '${tanggalBuka}'::date, '10:00', 'ambil', null, 'toko2', jsonb_build_array(jsonb_build_object('produk_id', '${prodT2}', 'jumlah', 1, 'detail', '{}'::jsonb)))`));
  assert.ok(dT2.id);

  // 3. Buka kembali tanggalBuka -> pesanan baru untuk t1 kembali diterima.
  sql(`delete from public.tanggal_tutup where toko_id = '${t1}' and tanggal = '${tanggalBuka}'`);
  const dBuka = JSON.parse(rpc(`public.simpan_draf_v2('${t1}', '${c1}', 'agen', 'k-d5', '${tanggalBuka}'::date, '15:00', 'ambil', null, 'buka lagi', jsonb_build_array(jsonb_build_object('produk_id', '${prod2}', 'jumlah', 1, 'detail', '{}'::jsonb)))`));
  assert.ok(dBuka.id);

  console.log("Lulus uji PostgreSQL Phase 6.4 (tanggal tutup + terdampak, hari_buka, kecualikan uji, buka ulang, dan isolasi toko).");
} finally {
  if (existsSync(join(data, "postmaster.pid"))) {
    try { execFileSync(prog("pg_ctl"), ["-D", data, "-m", "immediate", "-w", "stop"], { ...opsi, stdio: "ignore" }); } catch {}
  }
  rmSync(sementara, { recursive: true, force: true, maxRetries: 3 });
}
