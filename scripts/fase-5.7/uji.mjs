// Uji regresi PostgreSQL Phase 5.4-5.6: pemeriksaan bukti, sengketa, refund v2, dan pelacakan/nota.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { randomBytes, randomUUID } from "node:crypto";

const akar = resolve(import.meta.dirname, "../..");
const folderMigrasi = join(akar, "supabase/migrations");
const pgBin = process.env.PG_BIN ?? "C:\\Program Files\\PostgreSQL\\18\\bin";
const prog = (nama) => join(pgBin, nama);
const sementara = mkdtempSync(join(tmpdir(), "kuelola-fase-5-7-"));
const data = join(sementara, "pg");
const sandi = join(sementara, "pw");
const env = { ...process.env };
for (const k of Object.keys(env)) if (k.startsWith("PG")) delete env[k];
env.PGPASSWORD = randomBytes(32).toString("hex");
const opsi = { env, encoding: "utf8", windowsHide: true, timeout: 60000 };
let port;

function psql(input, { bolehGagal = false, db = "postgres" } = {}) {
  try {
    return execFileSync(
      prog("psql"),
      ["-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-p", String(port), "-U", "postgres", "-d", db],
      { ...opsi, input, stdio: "pipe" },
    ).trim();
  } catch (e) {
    if (bolehGagal) return String(e.stderr ?? e.message);
    throw new Error(`psql gagal:\n${e.stderr ?? e.message}`);
  }
}
const sql = (teks) => psql(teks);
const rpc = (teks) => JSON.parse(psql(`begin; set local role service_role; select (${teks})::text; commit;`));
function gagal(teks, pola) {
  const hasil = psql(`begin; set local role service_role; select (${teks})::text; commit;`, { bolehGagal: true });
  assert.ok(!/^\{/.test(hasil), `seharusnya gagal (${pola}) tetapi berhasil: ${hasil}`);
  assert.match(hasil, new RegExp(pola));
}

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

  const uid = "11111111-1111-1111-1111-111111111111";
  const tgl = new Date(Date.now() + 4 * 86400_000).toISOString().slice(0, 10);
  const { toko, produk, pel } = JSON.parse(sql(`
    insert into auth.users (id) values ('${uid}') on conflict do nothing;
    update public.toko set nama = 'Toko 5.7', slug = 'toko-57', deskripsi = 'uji', alamat = 'Dramaga',
      jam_buka = '08.00-17.00', minimal_hari_pesan = 1, cara_bayar = 'di_muka', rekening = 'BCA 123', nama_penerima = 'Toko 57'
    where pemilik_id = '${uid}';
    with t as (select id from public.toko where pemilik_id = '${uid}'),
    p as (
      insert into public.produk (toko_id, nama, harga, cara_jual, stok, satuan)
      select id, 'Brownies', 50000, 'siap', 10, 'kotak' from t returning id, toko_id
    ),
    aktif as (update public.toko set status = 'aktif' where pemilik_id = '${uid}' returning id),
    c as (
      insert into public.pelanggan (toko_id, kanal, id_kanal, nama)
      select id, 'web', 'tamu-57', 'Tamu 57' from aktif returning id
    )
    select json_build_object('toko', p.toko_id, 'produk', p.id, 'pel', c.id) from p, c;
  `));

  // 1. Buat pesanan, setujui, kirim instruksi -> token_lacak aktif tanpa token_nota.
  const d1 = rpc(`public.ajukan_pesanan_langsung_v2('${toko}', '${pel}', 'agen:${pel}', '${randomUUID()}', '${tgl}'::date, '10:00'::time, 'ambil', null, null, '[{"produk_id":"${produk}","jumlah":2,"detail":{}}]'::jsonb, 0, null, 100000)`);
  const s1 = rpc(`public.setujui_pesanan_v2('${toko}', '${d1.id}', 'penjual:${toko}', '${randomUUID()}', ${d1.versi})`);
  const i1 = rpc(`public.catat_instruksi_v2('${toko}', '${s1.pembayaran.id}', 'penjual:${toko}', '${randomUUID()}', true, now())`);
  const tokLacak = sql(`select token_lacak from public.pesanan where id = '${d1.id}'`);
  assert.ok(tokLacak.length >= 32, "token_lacak harus terbit setelah disetujui");
  const lacak1 = rpc(`public.lacak_pesanan_v2('${tokLacak}')`);
  assert.equal(lacak1.kode, d1.kode);
  assert.equal(lacak1.token_nota, null, "token_nota belum boleh tampil sebelum selesai");

  // 2. Foto ambigu -> kaitkan_bukti_v2 -> periksa_bukti_v2 (tolak lalu terima) + sengketa_dana_v2.
  const pesanId = sql(`
    insert into public.pesan (toko_id, pelanggan_id, arah, isi, status_kirim, foto_masuk)
    values ('${toko}', '${pel}', 'masuk', '[foto]', 'diterima', true) returning id;
  `);
  rpc(`public.tinjau_foto_v2('${toko}', '${pesanId}', array['${d1.id}']::uuid[], '${toko}/${pesanId}/bukti.png', 'bukti_ambigu')`);
  const kand = sql(`select count(*) from public.kandidat_bukti_v2('${toko}', '${d1.id}')`);
  assert.equal(kand, "1");

  const kait = rpc(`public.kaitkan_bukti_v2('${toko}', '${d1.id}', '${pesanId}', 'penjual:${toko}', '${randomUUID()}', ${i1.pesanan_versi}, 'kaitkan', 'Foto cocok')`);
  gagal(`public.kaitkan_bukti_v2('${toko}', '${d1.id}', '${pesanId}', 'penjual:${toko}', '${randomUUID()}', ${kait.versi}, 'kaitkan', 'Ulang')`, "status_tidak_sesuai|bukti_sudah_dipakai");

  const tolakB = rpc(`public.periksa_bukti_v2('${toko}', '${d1.id}', '${kait.bukti_id}', 'penjual:${toko}', '${randomUUID()}', ${kait.versi}, 'tolak', 'Nominal kurang')`);
  assert.equal(tolakB.pembayaran_status, "perlu_cek");
  const terimaB = rpc(`public.periksa_bukti_v2('${toko}', '${d1.id}', '${kait.bukti_id}', 'penjual:${toko}', '${randomUUID()}', ${tolakB.versi}, 'terima', 'Mutasi cocok')`);
  assert.equal(terimaB.status, "diproses");

  const siap = rpc(`public.putuskan_pesanan_v2('${toko}', '${d1.id}', 'penjual:${toko}', '${randomUUID()}', ${terimaB.versi}, 'siap')`);
  const bukaS = rpc(`public.sengketa_dana_v2('${toko}', '${d1.id}', 'penjual:${toko}', '${randomUUID()}', ${siap.versi}, 'buka', 'Cek mutasi')`);
  gagal(`public.putuskan_pesanan_v2('${toko}', '${d1.id}', 'penjual:${toko}', '${randomUUID()}', ${bukaS.versi}, 'selesai')`, "status_tidak_sesuai");
  const tutupS = rpc(`public.sengketa_dana_v2('${toko}', '${d1.id}', 'penjual:${toko}', '${randomUUID()}', ${bukaS.versi}, 'tutup', 'Dana aman')`);
  const selesai = rpc(`public.putuskan_pesanan_v2('${toko}', '${d1.id}', 'penjual:${toko}', '${randomUUID()}', ${tutupS.versi}, 'selesai')`);
  assert.equal(selesai.status, "selesai");

  // 3. Lacak kini menampilkan token_nota; terbit ulang nota mencabut token lama tanpa memperpanjang pelacakan.
  const lacak2 = rpc(`public.lacak_pesanan_v2('${tokLacak}')`);
  assert.ok(lacak2.token_nota, "token_nota harus tampil saat selesai dan lunas");
  const lacakBatasAwal = sql(`select berlaku_sampai from private.akses_dokumen where pesanan_id = '${d1.id}' and jenis = 'lacak'`);
  const kirimanNota = rpc(`public.klaim_kiriman_v2()`);
  rpc(`public.hasil_kiriman_v2('${toko}', '${kirimanNota.id}', '${kirimanNota.sewa}', 'sukses', 'Nota dikirim', null, null, null)`);
  rpc(`public.antre_nota_v2('${toko}', '${d1.id}', ${selesai.versi}, '${randomUUID()}', true)`);
  const lacakBatasAkhir = sql(`select berlaku_sampai from private.akses_dokumen where pesanan_id = '${d1.id}' and jenis = 'lacak'`);
  assert.equal(lacakBatasAkhir, lacakBatasAwal, "terbit ulang nota tidak boleh memperpanjang pelacakan");
  assert.equal(sql(`select public.nota_sah_v2('${lacak2.token_nota}')`), "f", "token nota lama harus dicabut");

  // 4. Refund dengan dana_diterima -> catat mutasi negatif.
  const ref = rpc(`public.catat_refund_v2('${toko}', '${d1.id}', 'penjual:${toko}', '${randomUUID()}', ${selesai.versi + 1}, 'ajukan', null, 30000, 'Kurang kotak', null, null, 100000)`);
  rpc(`public.catat_refund_v2('${toko}', '${d1.id}', 'penjual:${toko}', '${randomUUID()}', ${ref.versi}, 'catat', '${ref.refund_id}', null, null, now(), '${toko}/${d1.id}/ref.png')`);
  assert.equal(sql(`select sum(nilai) from public.mutasi_penjualan where pesanan_id = '${d1.id}'`), "70000");

  // 5. Audit SQL 5.4, 5.5, 5.6 semuanya jalan tanpa error.
  sql(readFileSync(join(akar, "supabase/audit-pemeriksaan-sengketa-fase-5-4.sql"), "utf8"));
  sql(readFileSync(join(akar, "supabase/audit-refund-fase-5-5.sql"), "utf8"));
  sql(readFileSync(join(akar, "supabase/audit-pelacakan-nota-fase-5-6.sql"), "utf8"));

  console.log("Lulus uji regresi Phase 5.4-5.6 (bukti, sengketa, refund, pelacakan/nota, dan 3 audit SQL).");
} finally {
  if (existsSync(join(data, "postmaster.pid"))) {
    try { execFileSync(prog("pg_ctl"), ["-D", data, "-m", "immediate", "-w", "stop"], { ...opsi, stdio: "ignore" }); } catch {}
  }
  rmSync(sementara, { recursive: true, force: true, maxRetries: 3 });
}
