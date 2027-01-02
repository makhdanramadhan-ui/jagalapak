// Uji perilaku RPC v2 di klaster PostgreSQL sementara.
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
const sementara = mkdtempSync(join(tmpdir(), "kuelola-v2-perilaku-"));
const data = join(sementara, "pg");
const sandi = join(sementara, "pw");
const env = { ...process.env };
for (const k of Object.keys(env)) if (k.startsWith("PG")) delete env[k];
env.PGPASSWORD = randomBytes(32).toString("hex");
const opsi = { env, encoding: "utf8", windowsHide: true, timeout: 60000 };
const db = "perilaku";

let port;

function psql(input, { bolehGagal = false, dbTarget = db } = {}) {
  try {
    return execFileSync(
      prog("psql"),
      ["-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-p", String(port), "-U", "postgres", "-d", dbTarget],
      { ...opsi, input, stdio: "pipe" },
    ).trim();
  } catch (e) {
    if (bolehGagal) return String(e.stderr ?? e.message);
    throw new Error(`psql gagal:\n${e.stderr ?? e.message}\nSQL:\n${input.slice(0, 400)}`);
  }
}
const sql = (teks) => psql(teks);
const rpc = (teks, peran = "service_role") =>
  JSON.parse(psql(`begin; set local role ${peran}; select (${teks})::text; commit;`));
function gagal(teks, pola, peran = "service_role") {
  const hasil = psql(`begin; set local role ${peran}; select (${teks})::text; commit;`, { bolehGagal: true });
  assert.ok(!/^\{/.test(hasil), `seharusnya gagal (${pola}) tetapi berhasil: ${hasil}`);
  assert.match(hasil, new RegExp(pola), `galat tidak cocok: ${hasil}`);
}
const item = (arr) => `'${JSON.stringify(arr)}'::jsonb`;

let langkah = 0;
function lulus(nama) {
  langkah += 1;
  console.log(`  ok ${langkah} ${nama}`);
}

try {
  const server = createServer();
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  port = server.address().port;
  await new Promise((ok) => server.close(ok));

  writeFileSync(sandi, env.PGPASSWORD);
  execFileSync(prog("initdb"), ["-D", data, "-U", "postgres", "-A", "scram-sha-256", "--pwfile=" + sandi,
    "--locale=C", "-E", "UTF8", "--no-sync"], { ...opsi, stdio: "ignore" });
  unlinkSync(sandi);
  execFileSync(prog("pg_ctl"), ["-D", data, "-l", join(sementara, "postgres.log"),
    "-o", `-p ${port} -h 127.0.0.1${process.platform === "win32" ? "" : ` -k ${sementara}`}`, "-w", "start"], { ...opsi, stdio: "ignore" });

  psql("create database " + db + ";", { dbTarget: "postgres" });
  const lingkungan = readFileSync(join(akar, "supabase/uji/lingkungan.sql"), "utf8");
  psql(lingkungan, { dbTarget: "postgres" });
  psql(lingkungan.replace(/^create role .*;$/gm, ""));

  for (const n of readdirSync(folderMigrasi).sort()) {
    psql(readFileSync(join(folderMigrasi, n), "utf8"));
  }

  psql(`
    insert into auth.users (id) values ('11111111-1111-1111-1111-111111111111');
    update public.toko set nama = 'Kue Bunda', slug = 'kue-bunda', deskripsi = 'contoh',
      alamat = 'Dramaga', jam_buka = '08.00-17.00', minimal_hari_pesan = 1, kapasitas_harian = 1,
      cara_bayar = 'di_muka', rekening = 'BCA 123', nama_penerima = 'Bunda'
    where pemilik_id = '11111111-1111-1111-1111-111111111111';
    insert into public.produk (toko_id, nama, harga, cara_jual, stok)
    select id, 'Bolu', 50000, 'siap', 10 from public.toko where slug = 'kue-bunda';
    insert into public.produk (toko_id, nama, harga, cara_jual, stok)
    select id, 'Tart', 100000, 'preorder', 0 from public.toko where slug = 'kue-bunda';
    update public.toko set status = 'aktif' where slug = 'kue-bunda';
    insert into public.pelanggan (toko_id, kanal, id_kanal, nama)
    select id, 'web', 'tamu-1', 'Tamu' from public.toko where slug = 'kue-bunda';
    insert into public.pelanggan (toko_id, kanal, id_kanal, nama)
    select id, 'uji', 'uji-1', 'Uji' from public.toko where slug = 'kue-bunda';
  `);

  const toko = sql("select id from public.toko where slug = 'kue-bunda'");
  const web = sql("select id from public.pelanggan where id_kanal = 'tamu-1'");
  const uji = sql("select id from public.pelanggan where id_kanal = 'uji-1'");
  const siap = sql("select id from public.produk where nama = 'Bolu'");
  const pre = sql("select id from public.produk where nama = 'Tart'");
  const stokSiap = () => Number(sql(`select stok from public.produk where id = '${siap}'`));

  // A. Alur di muka, pembayaran penuh, nota, dan refund.
  {
    const d1 = rpc(`public.simpan_draf_v2('${toko}', '${web}', 'agen', 'k-draf-1', current_date + 2, null, 'ambil', null, 'pesanan pertama', ${item([{ produk_id: siap, jumlah: 2, detail: {} }])})`);
    assert.equal(d1.status, "draf");
    assert.equal(d1.versi, 1);
    assert.equal(d1.total, 100000);

    const aj1 = rpc(`public.ajukan_pesanan_v2('${toko}', '${d1.id}', 'agen', 'k-ajukan-1', 1)`);
    assert.equal(aj1.status, "menunggu");
    assert.equal(aj1.versi, 2);

    const st1 = rpc(`public.setujui_pesanan_v2('${toko}', '${d1.id}', 'penjual', 'k-setuju-1', 2)`);
    assert.equal(st1.status, "disetujui");
    assert.equal(st1.versi, 3);
    assert.equal(st1.pembayaran.metode, "di_muka");
    assert.equal(st1.pembayaran.status, "belum_ditagih");
    assert.equal(st1.pembayaran.nominal, 100000);
    assert.equal(st1.pembayaran.durasi_detik, 10800);
    const bayar1 = st1.pembayaran.id;

    assert.deepEqual(rpc(`public.setujui_pesanan_v2('${toko}', '${d1.id}', 'penjual', 'k-setuju-1', 2)`), st1);
    assert.equal(sql(`select count(*) from public.pembayaran where pesanan_id = '${d1.id}'`), "1");
    gagal(`public.setujui_pesanan_v2('${toko}', '${d1.id}', 'penjual', 'k-setuju-1', 99)`, "kunci_berbeda");

    assert.equal(stokSiap(), 10, "persetujuan tidak memotong stok fisik");
    assert.equal(sql(`select count(*) from public.reservasi where pesanan_id = '${d1.id}' and jenis = 'stok' and status = 'ditahan' and jumlah = 2`), "1");
    assert.equal(sql(`select count(*) from private.pekerjaan where toko_id = '${toko}' and jenis = 'kirim_instruksi' and status = 'siap' and kunci_unik = 'instruksi:${d1.id}'`), "1");
    lulus("draf, ajukan, setujui di_muka menahan stok dan menjadwalkan instruksi");

    const inst1 = rpc(`public.catat_instruksi_v2('${toko}', '${bayar1}', 'server', 'k-inst-1', true)`);
    assert.equal(inst1.status, "menunggu_bayar");
    assert.equal(inst1.berubah, true);
    assert.equal(inst1.pesanan_versi, 4);
    assert.equal(sql(`select extract(epoch from (kedaluwarsa_pada - instruksi_terkirim_pada))::int from public.pembayaran where id = '${bayar1}'`), "10800");

    const inst2 = rpc(`public.catat_instruksi_v2('${toko}', '${bayar1}', 'server', 'k-inst-2', true, clock_timestamp() + interval '1 hour')`);
    assert.equal(inst2.berubah, false);
    assert.equal(inst2.instruksi_terkirim_pada, inst1.instruksi_terkirim_pada);
    assert.equal(inst2.kedaluwarsa_pada, inst1.kedaluwarsa_pada);
    assert.equal(inst2.pesanan_versi, 4);
    lulus("kirim instruksi menetapkan tenggat 3 jam dan kirim ulang tidak menggeser");

    const bukti1 = rpc(`public.terima_bukti_v2('${toko}', '${d1.id}', 'server', 'k-bukti-1', 4, '${"a".repeat(64)}', null, null, 'REF-1')`);
    assert.equal(bukti1.tepat_waktu, true);
    assert.equal(bukti1.versi, 5);
    assert.equal(sql(`select status from public.pembayaran where id = '${bayar1}'`), "memeriksa");

    const nilai1 = rpc(`public.nilai_bukti_v2('${toko}', '${bukti1.bukti_id}', 'ai', 'k-nilai-1', 5, 'cocok', array['jumlah_cocok'])`);
    assert.equal(nilai1.pesanan_status, "diproses");
    assert.equal(nilai1.pembayaran_status, "bukti_cocok");
    assert.equal(nilai1.versi, 6);
    assert.equal(stokSiap(), 8, "produksi memotong stok fisik sekali");
    assert.equal(sql(`select status from public.reservasi where pesanan_id = '${d1.id}'`), "digunakan");
    assert.equal(sql(`select count(*) from public.mutasi_penjualan where pesanan_id = '${d1.id}'`), "0", "belum ada omzet sebelum selesai");
    assert.equal(sql(`select count(*) from private.akses_dokumen where pesanan_id = '${d1.id}' and jenis = 'nota'`), "0", "nota belum terbit sebelum selesai");
    lulus("bukti cocok memulai produksi tanpa omzet lebih awal");

    gagal(`public.hapus_toko_permanen('${toko}')`, 'masih_ada_pesanan_aktif');
    const siap1 = rpc(`public.putuskan_pesanan_v2('${toko}', '${d1.id}', 'penjual', 'k-siap-1', 6, 'siap')`);
    assert.equal(siap1.status, "siap_diambil");
    assert.equal(siap1.versi, 7);

    const selesai1 = rpc(`public.putuskan_pesanan_v2('${toko}', '${d1.id}', 'penjual', 'k-selesai-1', 7, 'selesai')`);
    assert.equal(selesai1.status, "selesai");
    assert.equal(selesai1.pembayaran_status, "lunas");
    assert.equal(selesai1.versi, 8);
    // Kedua skenario hanya untuk klaster sementara dan selalu di-rollback.
    const cekHapus = sql(`begin;
      insert into public.refund(toko_id,pesanan_id,nominal,alasan)
      values ('${toko}','${d1.id}',5000,'Uji refund tertunda');
      do $uji$ begin
        perform public.hapus_toko_permanen('${toko}');
        raise exception 'refund tertunda tidak dicegah';
      exception when raise_exception then
        if sqlerrm <> 'masih_ada_pesanan_aktif' then raise; end if;
      end $uji$;
      rollback;
      begin;
      select public.hapus_toko_permanen('${toko}')->>'terhapus';
      rollback;`);
    assert.equal(cekHapus, "true");
    assert.equal(sql(`select count(*) || '|' || sum(nilai) from public.mutasi_penjualan where pesanan_id = '${d1.id}' and jenis = 'penjualan'`), "1|100000");
    assert.equal(sql(`select count(*) from private.akses_dokumen where pesanan_id = '${d1.id}' and jenis = 'nota' and dicabut_pada is null and berlaku_sampai = (select selesai_pada + interval '30 days' from public.pesanan where id = '${d1.id}')`), "1");
    assert.equal(sql(`select (p.lunas_pada = s.selesai_pada)::text || '|' || p.dana_diterima || '|' || p.status from public.pembayaran p join public.pesanan s on s.id = p.pesanan_id where p.id = '${bayar1}'`), "true|100000|lunas");

    gagal(`public.putuskan_pesanan_v2('${toko}', '${d1.id}', 'penjual', 'k-selesai-2', 8, 'selesai')`, "status_tidak_sesuai");
    assert.equal(sql(`select count(*) from public.mutasi_penjualan where pesanan_id = '${d1.id}'`), "1", "selesai ganda tidak menggandakan mutasi");
    lulus("selesai menerbitkan satu mutasi penjualan dan satu akses nota");

    const r1 = rpc(`public.catat_refund_v2('${toko}', '${d1.id}', 'penjual', 'k-ref-1', 8, 'ajukan', null, 25000, 'kurang satu')`);
    assert.equal(r1.status, "menunggu_bukti");
    assert.equal(r1.versi, 9);
    const r2 = rpc(`public.catat_refund_v2('${toko}', '${d1.id}', 'penjual', 'k-ref-2', 9, 'catat', '${r1.refund_id}', null, null, now(), 'bukti/refund.jpg')`);
    assert.equal(r2.status, "tercatat");
    assert.equal(r2.versi, 10);
    assert.equal(sql(`select count(*) || '|' || sum(nilai) from public.mutasi_penjualan where pesanan_id = '${d1.id}'`), "2|75000");
    assert.equal(sql(`select count(*) from public.mutasi_penjualan where pesanan_id = '${d1.id}' and refund_id = '${r1.refund_id}' and nilai = -25000`), "1");
    gagal(`public.catat_refund_v2('${toko}', '${d1.id}', 'penjual', 'k-ref-3', 10, 'ajukan', null, 80000, 'terlalu besar')`, "refund_melebihi_dana");
    lulus("alur refund mencatat mutasi negatif dan menolak melebihi dana");
  }

  // B. Kedaluwarsa tanpa bukti melepas reservasi.
  {
    const d2 = rpc(`public.simpan_draf_v2('${toko}', '${web}', 'agen', 'k-draf-2', current_date + 2, null, 'ambil', null, null, ${item([{ produk_id: siap, jumlah: 1, detail: {} }])})`);
    const aj2 = rpc(`public.ajukan_pesanan_v2('${toko}', '${d2.id}', 'agen', 'k-ajukan-2', 1)`);
    const st2 = rpc(`public.setujui_pesanan_v2('${toko}', '${d2.id}', 'penjual', 'k-setuju-2', ${aj2.versi})`);
    rpc(`public.catat_instruksi_v2('${toko}', '${st2.pembayaran.id}', 'server', 'k-inst-3', true)`);
    assert.equal(sql(`select count(*) from public.reservasi where pesanan_id = '${d2.id}' and status = 'ditahan'`), "1");
    sql(`update public.pembayaran set instruksi_terkirim_pada = now() - interval '4 hours', kedaluwarsa_pada = now() - interval '4 hours' + durasi_detik * interval '1 second' where id = '${st2.pembayaran.id}'`);

    const exp2 = rpc(`public.kedaluwarsakan_v2('${toko}', '${d2.id}', 'cron', 'k-exp-1')`);
    assert.equal(exp2.kedaluwarsa, true);
    assert.equal(exp2.status, "dibatalkan");
    assert.equal(exp2.pembayaran_status, "kedaluwarsa");
    assert.equal(exp2.versi, 5);
    assert.equal(sql(`select alasan_batal from public.pesanan where id = '${d2.id}'`), "waktu_habis");
    assert.equal(sql(`select status from public.reservasi where pesanan_id = '${d2.id}'`), "dilepas");
    assert.equal(stokSiap(), 8, "kedaluwarsa tidak memotong stok fisik");
    assert.equal(sql(`select coalesce(sum(jumlah), 0) from public.stok_ditahan('${toko}')`), "0");
    assert.deepEqual(rpc(`public.kedaluwarsakan_v2('${toko}', '${d2.id}', 'cron', 'k-exp-1')`), exp2);
    lulus("kedaluwarsa tanpa bukti membatalkan dan melepas reservasi");
  }

  // C. Batas tepat waktu dan bukti gagal tepat waktu.
  {
    const d3 = rpc(`public.simpan_draf_v2('${toko}', '${web}', 'agen', 'k-draf-3', current_date + 2, null, 'ambil', null, null, ${item([{ produk_id: siap, jumlah: 1, detail: {} }])})`);
    const aj3 = rpc(`public.ajukan_pesanan_v2('${toko}', '${d3.id}', 'agen', 'k-ajukan-3', 1)`);
    const st3 = rpc(`public.setujui_pesanan_v2('${toko}', '${d3.id}', 'penjual', 'k-setuju-3', ${aj3.versi})`);
    const bayar3 = st3.pembayaran.id;
    rpc(`public.catat_instruksi_v2('${toko}', '${bayar3}', 'server', 'k-inst-4', true)`);

    gagal(`public.terima_bukti_v2('${toko}', '${d3.id}', 'server', 'ulang-sidik', 4, '${"a".repeat(64)}')`, "bukti_sudah_dipakai");
    gagal(`public.terima_bukti_v2('${toko}', '${d3.id}', 'server', 'ulang-ref', 4, '${"d".repeat(64)}', null, null, 'REF-1')`, "bukti_sudah_dipakai");
    const bukti3 = rpc(`public.terima_bukti_v2('${toko}', '${d3.id}', 'server', 'k-bukti-3', 4, '${"b".repeat(64)}', null, null, null, (select kedaluwarsa_pada from public.pembayaran where id = '${bayar3}'))`);
    assert.equal(bukti3.tepat_waktu, true, "bukti pada detik terakhir tenggat tetap tepat waktu");
    assert.equal(bukti3.versi, 5);

    const nilai3 = rpc(`public.nilai_bukti_v2('${toko}', '${bukti3.bukti_id}', 'ai', 'k-nilai-3', 5, 'tidak_cocok', array['buram'])`);
    assert.equal(nilai3.pesanan_status, "disetujui");
    assert.equal(nilai3.pembayaran_status, "menunggu_bayar");
    assert.equal(nilai3.versi, 6);

    sql(`update public.pembayaran set instruksi_terkirim_pada = now() - interval '4 hours', kedaluwarsa_pada = now() - interval '4 hours' + durasi_detik * interval '1 second' where id = '${bayar3}'`);
    const exp3 = rpc(`public.kedaluwarsakan_v2('${toko}', '${d3.id}', 'cron', 'k-exp-3')`);
    assert.equal(exp3.kedaluwarsa, false);
    assert.equal(exp3.status, "disetujui");
    assert.equal(exp3.pembayaran_status, "perlu_cek");
    assert.equal(exp3.versi, 6);
    assert.equal(sql(`select status from public.pesanan where id = '${d3.id}'`), "disetujui");
    assert.equal(sql(`select status from public.reservasi where pesanan_id = '${d3.id}'`), "ditahan");
    lulus("bukti gagal tepat waktu menahan pesanan untuk perlu_cek");
  }

  // D. Alur saat ambil.
  {
    sql(`update public.toko set cara_bayar = 'saat_ambil' where id = '${toko}'`);
    const d4 = rpc(`public.simpan_draf_v2('${toko}', '${web}', 'agen', 'k-draf-4', current_date + 2, null, 'ambil', null, null, ${item([{ produk_id: siap, jumlah: 1, detail: {} }])})`);
    const aj4 = rpc(`public.ajukan_pesanan_v2('${toko}', '${d4.id}', 'agen', 'k-ajukan-4', 1)`);
    const st4 = rpc(`public.setujui_pesanan_v2('${toko}', '${d4.id}', 'penjual', 'k-setuju-4', ${aj4.versi})`);
    assert.equal(st4.status, "diproses");
    assert.equal(st4.versi, 3);
    assert.equal(st4.pembayaran.metode, "saat_ambil");
    assert.equal(st4.pembayaran.status, "saat_serah");
    assert.equal(st4.pembayaran.durasi_detik, 10800);
    assert.equal(stokSiap(), 7);
    assert.equal(sql(`select status from public.reservasi where pesanan_id = '${d4.id}' and jenis = 'stok'`), "digunakan");
    assert.equal(sql(`select count(*) from private.pekerjaan where kunci_unik = 'instruksi:${d4.id}'`), "0");

    const siap4 = rpc(`public.putuskan_pesanan_v2('${toko}', '${d4.id}', 'penjual', 'k-siap-4', ${st4.versi}, 'siap')`);
    assert.equal(siap4.status, "siap_diambil");
    const selesai4 = rpc(`public.putuskan_pesanan_v2('${toko}', '${d4.id}', 'penjual', 'k-selesai-4', ${siap4.versi}, 'selesai')`);
    assert.equal(selesai4.status, "selesai");
    assert.equal(selesai4.pembayaran_status, "lunas");
    assert.equal(sql(`select count(*) || '|' || sum(nilai) from public.mutasi_penjualan where pesanan_id = '${d4.id}'`), "1|50000");
    assert.equal(sql(`select count(*) from private.akses_dokumen where pesanan_id = '${d4.id}' and jenis = 'nota'`), "1");
    lulus("saat ambil langsung diproses, stok terpotong, tanpa instruksi");
  }

  // E. Kanal uji: durasi 120 detik, tanpa reservasi dan tanpa omzet.
  {
    sql(`update public.toko set cara_bayar = 'di_muka' where id = '${toko}'`);
    const dU = rpc(`public.simpan_draf_v2('${toko}', '${uji}', 'agen', 'k-draf-uji', current_date + 2, null, 'ambil', null, null, ${item([{ produk_id: siap, jumlah: 1, detail: {} }])})`);
    const ajU = rpc(`public.ajukan_pesanan_v2('${toko}', '${dU.id}', 'agen', 'k-ajukan-uji', 1)`);
    const stU = rpc(`public.setujui_pesanan_v2('${toko}', '${dU.id}', 'penjual', 'k-setuju-uji', ${ajU.versi})`);
    assert.equal(stU.status, "disetujui");
    assert.equal(stU.pembayaran.durasi_detik, 120);
    assert.equal(stU.pembayaran.nominal, 50000);
    assert.equal(stokSiap(), 7);
    assert.equal(sql(`select count(*) from public.reservasi where pesanan_id = '${dU.id}'`), "0");

    const instU = rpc(`public.catat_instruksi_v2('${toko}', '${stU.pembayaran.id}', 'server', 'k-inst-uji', true)`);
    assert.equal(sql(`select extract(epoch from (kedaluwarsa_pada - instruksi_terkirim_pada))::int from public.pembayaran where id = '${stU.pembayaran.id}'`), "120");
    const buktiU = rpc(`public.terima_bukti_v2('${toko}', '${dU.id}', 'server', 'k-bukti-uji', ${instU.pesanan_versi}, '${"c".repeat(64)}')`);
    assert.equal(buktiU.tepat_waktu, true);
    const nilaiU = rpc(`public.nilai_bukti_v2('${toko}', '${buktiU.bukti_id}', 'ai', 'k-nilai-uji', ${buktiU.versi}, 'cocok')`);
    assert.equal(nilaiU.pesanan_status, "diproses");
    const siapU = rpc(`public.putuskan_pesanan_v2('${toko}', '${dU.id}', 'penjual', 'k-siap-uji', ${nilaiU.versi}, 'siap')`);
    const selesaiU = rpc(`public.putuskan_pesanan_v2('${toko}', '${dU.id}', 'penjual', 'k-selesai-uji', ${siapU.versi}, 'selesai')`);
    assert.equal(selesaiU.status, "selesai");
    assert.equal(selesaiU.pembayaran_status, "lunas");
    assert.equal(sql(`select count(*) from public.mutasi_penjualan where pesanan_id = '${dU.id}'`), "0", "kanal uji tidak membuat omzet");
    assert.equal(sql(`select count(*) from private.akses_dokumen where pesanan_id = '${dU.id}' and jenis = 'nota'`), "0", "kanal uji tidak menerbitkan nota");
    lulus("kanal uji memakai durasi 120 detik tanpa reservasi, omzet, dan nota");
  }

  // F. Preorder campuran, kapasitas harian, dan revisi.
  {
    const dF = rpc(`public.simpan_draf_v2('${toko}', '${web}', 'agen', 'k-draf-f', current_date + 3, null, 'ambil', null, null, ${item([{ produk_id: siap, jumlah: 1, detail: {} }, { produk_id: pre, jumlah: 1, detail: {} }])})`);
    assert.equal(dF.total, 150000);
    const ajF = rpc(`public.ajukan_pesanan_v2('${toko}', '${dF.id}', 'agen', 'k-ajukan-f', 1)`);
    const stF = rpc(`public.setujui_pesanan_v2('${toko}', '${dF.id}', 'penjual', 'k-setuju-f', ${ajF.versi})`);
    assert.equal(stF.status, "disetujui");
    assert.equal(stF.pembayaran.nominal, 150000);
    assert.equal(stokSiap(), 7, "stok siap baru ditahan, belum dipotong");
    assert.equal(sql(`select count(*) from public.reservasi where pesanan_id = '${dF.id}' and jenis = 'stok' and status = 'ditahan' and jumlah = 1`), "1");
    assert.equal(sql(`select count(*) from public.reservasi where pesanan_id = '${dF.id}' and jenis = 'slot' and status = 'ditahan' and jumlah = 1`), "1");
    assert.equal(sql(`select coalesce(sum(jumlah), 0) from public.stok_ditahan('${toko}')`), "2", "ditahan: 1 dari pesanan bukti gagal + 1 dari pesanan campuran");

    const dF2 = rpc(`public.simpan_draf_v2('${toko}', '${web}', 'agen', 'k-draf-f2', current_date + 4, null, 'ambil', null, null, ${item([{ produk_id: pre, jumlah: 1, detail: {} }])})`);
    const ajF2 = rpc(`public.ajukan_pesanan_v2('${toko}', '${dF2.id}', 'agen', 'k-ajukan-f2', 1)`);
    const dF3 = rpc(`public.simpan_draf_v2('${toko}', '${web}', 'agen', 'k-draf-f3', current_date + 4, null, 'ambil', null, null, ${item([{ produk_id: pre, jumlah: 1, detail: {} }])})`);
    const ajF3 = rpc(`public.ajukan_pesanan_v2('${toko}', '${dF3.id}', 'agen', 'k-ajukan-f3', 1)`);
    const stF2 = rpc(`public.setujui_pesanan_v2('${toko}', '${dF2.id}', 'penjual', 'k-setuju-f2', ${ajF2.versi})`);
    assert.equal(stF2.status, "disetujui");
    assert.equal(sql(`select count(*) from public.reservasi where pesanan_id = '${dF2.id}' and jenis = 'slot' and status = 'ditahan'`), "1");
    gagal(`public.setujui_pesanan_v2('${toko}', '${dF3.id}', 'penjual', 'k-setuju-f3', ${ajF3.versi})`, "tanggal_penuh");
    assert.equal(sql(`select status || '|' || versi from public.pesanan where id = '${dF3.id}'`), "menunggu|2");
    assert.equal(sql(`select count(*) from public.pembayaran where pesanan_id = '${dF3.id}'`), "0");
    lulus("pesanan campuran menahan stok dan slot; kapasitas harian menolak pesanan kedua");

    const dR = rpc(`public.simpan_draf_v2('${toko}', '${web}', 'agen', 'k-draf-r', current_date + 5, null, 'ambil', null, null, ${item([{ produk_id: pre, jumlah: 1, detail: {} }])})`);
    const ajR = rpc(`public.ajukan_pesanan_v2('${toko}', '${dR.id}', 'agen', 'k-ajukan-r', 1)`);
    const rev = rpc(`public.revisi_pesanan_v2('${toko}', '${dR.id}', 'agen', 'k-rev-1', ${ajR.versi}, 'usul', ${item([{ produk_id: pre, jumlah: 2, detail: {} }])})`);
    assert.equal(rev.status, "diusulkan");
    assert.equal(rev.versi, 3);
    assert.equal(rev.total, 200000);
    gagal(`public.setujui_pesanan_v2('${toko}', '${dR.id}', 'penjual', 'k-setuju-r', ${rev.versi})`, "revisi_tertunda");
    const terap = rpc(`public.revisi_pesanan_v2('${toko}', '${dR.id}', 'pelanggan', 'k-rev-2', ${rev.versi}, 'terapkan', null, '${rev.revisi_id}')`);
    assert.equal(terap.status, "diterapkan");
    assert.equal(terap.versi, 4);
    assert.equal(terap.total, 200000);
    assert.equal(sql(`select count(*) || '|' || sum(jumlah) from public.pesanan_item where pesanan_id = '${dR.id}'`), "1|2");
    const stR = rpc(`public.setujui_pesanan_v2('${toko}', '${dR.id}', 'penjual', 'k-setuju-r2', ${terap.versi})`);
    assert.equal(stR.status, "disetujui");
    assert.equal(stR.pembayaran.nominal, 200000);
    lulus("revisi pesanan diterapkan sebelum persetujuan");
  }

  // G. Hak eksekusi hanya untuk service_role.
  {
    const panggilan = `public.kedaluwarsakan_v2('${toko}', '00000000-0000-0000-0000-000000000000', 'cron', 'k-akses')`;
    gagal(panggilan, "permission denied", "authenticated");
    gagal(panggilan, "permission denied", "anon");
    lulus("authenticated dan anon tidak boleh mengeksekusi RPC v2");
  }

  psql(readFileSync(join(akar, "supabase/uji/bukti-macet.sql"), "utf8"));
  lulus("interupsi sesudah penerimaan bukti, eskalasi dan isolasi toko");
  psql(readFileSync(join(akar, "supabase/uji/kiriman.sql"), "utf8"));
  lulus("10 skenario kiriman, tenggat, pemulihan, stok, kapasitas dan intervensi penjual");
  console.log(`Lulus uji perilaku RPC v2 (${langkah} kelompok).`);
} finally {
  if (existsSync(join(data, "postmaster.pid"))) {
    try {
      execFileSync(prog("pg_ctl"), ["-D", data, "-m", "immediate", "-w", "stop"], { ...opsi, stdio: "ignore" });
    } catch {
      // klaster mungkin sudah berhenti
    }
  }
  try {
    rmSync(sementara, { recursive: true, force: true, maxRetries: 3 });
  } catch {
    // Windows kadang menahan berkas sementara
  }
}
