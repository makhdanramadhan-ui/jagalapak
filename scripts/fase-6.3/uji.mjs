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
const sementara = mkdtempSync(join(tmpdir(), "kuelola-fase63-"));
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
  const { t1, t2, c1 } = JSON.parse(sql(`
    insert into auth.users (id) values ('${uid1}'), ('${uid2}') on conflict do nothing;
    with x as (select id from public.toko where pemilik_id = '${uid1}'),
    y as (select id from public.toko where pemilik_id = '${uid2}'),
    a as (insert into public.pelanggan (toko_id, kanal, id_kanal, nama) select id, 'whatsapp', '628111', 'Ani' from x returning id)
    select json_build_object('t1', x.id, 't2', y.id, 'c1', a.id) from x, y, a;
  `));
  sql(`
    insert into public.produk (toko_id, nama, harga, cara_jual, stok, aktif)
    values ('${t1}', 'Brownies', 50000, 'siap', 5, true), ('${t2}', 'Bolu', 60000, 'siap', 5, true);
    update public.toko
    set nama = 'Toko ' || substr(id::text, 1, 4),
        slug = 'toko-' || substr(id::text, 1, 8),
        minimal_hari_pesan = 1,
        status = 'aktif'
    where id in ('${t1}', '${t2}');
  `);

  // 1. > 30 notifikasi dengan beberapa waktu sama -> kursor stabil tanpa duplikasi.
  sql(`
    insert into public.notifikasi (toko_id, kategori, kunci_peristiwa, perlu_tindakan, dibuat_pada)
    select '${t1}', 'info_' || i, 'k-' || i, false,
      case when i <= 10 then '2027-01-01T10:00:00Z'::timestamptz else '2027-01-01T09:00:00Z'::timestamptz + make_interval(mins => i) end
    from generate_series(1, 35) as s(i);
  `);
  const hal1 = JSON.parse(sql(`
    select json_agg(row_to_json(q)) from (
      select id, dibuat_pada from public.notifikasi where toko_id = '${t1}' order by dibuat_pada desc, id desc limit 30
    ) q
  `));
  assert.equal(hal1.length, 30);
  const akhir1 = hal1[29];
  const hal2 = JSON.parse(sql(`
    select json_agg(row_to_json(q)) from (
      select id, dibuat_pada from public.notifikasi
      where toko_id = '${t1}'
        and (dibuat_pada < '${akhir1.dibuat_pada}'::timestamptz or (dibuat_pada = '${akhir1.dibuat_pada}'::timestamptz and id < '${akhir1.id}'::uuid))
      order by dibuat_pada desc, id desc limit 30
    ) q
  `));
  assert.equal(hal2.length, 5);
  const gabungan = new Set([...hal1.map((x) => x.id), ...hal2.map((x) => x.id)]);
  assert.equal(gabungan.size, 35);

  // 2. Pengingat 3 jam maks 2x, membaca tidak menutup, aksi bisnis menutup, dan hapus riwayat 7 hari.
  rpc(`public.catat_perlu_dibalas_v3('${c1}')`);
  const nId = sql(`select id from public.notifikasi where toko_id = '${t1}' and pelanggan_id = '${c1}' and perlu_tindakan = true`);
  // Menandai dibaca tidak mengisi selesai_pada.
  sql(`update public.notifikasi set dibaca_pada = now() where id = '${nId}'`);
  assert.equal(sql(`select selesai_pada is null from public.notifikasi where id = '${nId}'`), "t");

  // Simulasi +3 jam -> pengingat ke-1, +6 jam -> pengingat ke-2, +9 jam -> berhenti.
  const p1 = JSON.parse(rpc(`public.proses_pengingat_notifikasi_v3(clock_timestamp() + interval '3 hours 1 minute')`));
  assert.equal(p1.length, 1);
  assert.equal(p1[0].pengingat_ke, 1);
  const p2 = JSON.parse(rpc(`public.proses_pengingat_notifikasi_v3(clock_timestamp() + interval '6 hours 2 minutes')`));
  assert.equal(p2.length, 1);
  assert.equal(p2[0].pengingat_ke, 2);
  const p3 = JSON.parse(rpc(`public.proses_pengingat_notifikasi_v3(clock_timestamp() + interval '9 hours 3 minutes')`));
  assert.equal(p3.length, 0);

  // Info biasa > 7 hari terhapus, tindakan terbuka tetap dipertahankan!
  const pBersih = JSON.parse(rpc(`public.proses_pengingat_notifikasi_v3('2027-01-09T00:00:00Z'::timestamptz)`));
  assert.equal(pBersih.length, 0);
  assert.equal(sql(`select count(*) from public.notifikasi where toko_id = '${t1}' and perlu_tindakan = false`), "0");
  assert.equal(sql(`select count(*) from public.notifikasi where id = '${nId}'`), "1");

  // Aksi bisnis (tutup_percakapan_v3) menutup notifikasi dan menjadwalkan hapus 7 hari sejak selesai.
  rpc(`public.tutup_percakapan_v3('${t1}', '${c1}')`);
  assert.equal(sql(`select selesai_pada is not null and pengingat_berikutnya is null from public.notifikasi where id = '${nId}'`), "t");
  rpc(`public.proses_pengingat_notifikasi_v3(clock_timestamp() + interval '8 days')`);
  assert.equal(sql(`select count(*) from public.notifikasi where id = '${nId}'`), "0");

  // 3. Dua perangkat dan dua toko: logout menghentikan push, login ulang memulihkan jika diizinkan, matikan memblokir pulihkan.
  const d1 = "aaaaaaaa-1111-4111-8111-111111111111";
  const d2 = "bbbbbbbb-2222-4222-8222-222222222222";
  const ep1 = "https://fcm.googleapis.com/fcm/send/d1";
  const ep2 = "https://fcm.googleapis.com/fcm/send/d2";
  const s1 = JSON.parse(rpc(`public.atur_push_v3('${t1}', '${d1}', 'nyalakan', 0, '${ep1}', 'p256', 'auth')`));
  assert.equal(s1.nyala, true);
  assert.equal(s1.diizinkan, true);
  const s2 = JSON.parse(rpc(`public.atur_push_v3('${t2}', '${d2}', 'nyalakan', 0, '${ep2}', 'p256', 'auth')`));
  assert.equal(s2.nyala, true);

  // Logout d1 di t1: aktif menjadi false, diizinkan tetap true -> pulihkan berhasil.
  const sKeluar = JSON.parse(rpc(`public.atur_push_v3('${t1}', '${d1}', 'keluar', 1)`));
  assert.equal(sKeluar.nyala, false);
  assert.equal(sKeluar.diizinkan, true);
  const sPulih = JSON.parse(rpc(`public.atur_push_v3('${t1}', '${d1}', 'pulihkan', 2, '${ep1}', 'p256', 'auth')`));
  assert.equal(sPulih.nyala, true);

  // Matikan manual di t1: diizinkan=false -> pulihkan ditolak.
  const sMati = JSON.parse(rpc(`public.atur_push_v3('${t1}', '${d1}', 'matikan', 3)`));
  assert.equal(sMati.nyala, false);
  assert.equal(sMati.diizinkan, false);
  assert.throws(
    () => rpc(`public.atur_push_v3('${t1}', '${d1}', 'pulihkan', 4, '${ep1}', 'p256', 'auth')`),
    /asal_ditolak/,
  );

  console.log("Lulus uji PostgreSQL Phase 6.3 (kursor 30 baris, pengingat 3 jam maks 2x, retensi 7 hari, dan 2 perangkat/2 toko).");
} finally {
  if (existsSync(join(data, "postmaster.pid"))) {
    try { execFileSync(prog("pg_ctl"), ["-D", data, "-m", "immediate", "-w", "stop"], { ...opsi, stdio: "ignore" }); } catch {}
  }
  rmSync(sementara, { recursive: true, force: true, maxRetries: 3 });
}
