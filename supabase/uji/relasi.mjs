import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { once } from "node:events";
import { setTimeout as jeda } from "node:timers/promises";

// JWT berumur pendek untuk PostgREST sementara. Tidak memakai kredensial proyek.
function token(kunci, role, sub) {
  const bagian = (objek) => Buffer.from(JSON.stringify(objek)).toString("base64url");
  const isi = bagian({ alg: "HS256", typ: "JWT" }) + "." +
    bagian({ role, sub, exp: Math.floor(Date.now() / 1000) + 60 });
  return isi + "." + createHmac("sha256", kunci).update(isi).digest("base64url");
}

export async function cekRelasi(sql, port, http) {
  const kunci = randomBytes(32).toString("hex");
  const sandi = randomBytes(32).toString("hex");
  sql(`create role penghubung login noinherit password '${sandi}';
       grant anon, authenticated, service_role to penghubung;`);
  const server = spawn(process.env.POSTGREST_BIN, [], {
    windowsHide: true,
    stdio: "ignore",
    env: {
      PATH: process.env.PATH, SystemRoot: process.env.SystemRoot,
      PGRST_DB_URI: `postgres://penghubung:${sandi}@127.0.0.1:${port}/postgres`,
      PGRST_DB_ANON_ROLE: "anon", PGRST_JWT_SECRET: kunci,
      PGRST_SERVER_HOST: "127.0.0.1", PGRST_SERVER_PORT: String(http),
    },
  });
  const tutup = once(server, "close");
  const baca = (jalur, jwt) => fetch(`http://127.0.0.1:${http}/${jalur}`, {
    headers: jwt ? { Authorization: "Bearer " + jwt } : {},
    signal: AbortSignal.timeout(3000), redirect: "error",
  });
  try {
    await once(server, "spawn");
    let anonim;
    for (let i = 0; i < 60; i++) {
      if (server.exitCode !== null) throw new Error("PostgREST berhenti: " + server.exitCode);
      anonim = await baca("toko").catch(() => null);
      if (anonim && anonim.status !== 503) break;
      await jeda(100);
    }
    assert.ok([401, 403].includes(anonim?.status), "Hak anon: " + anonim?.status);
    for (const n of [1, 2]) {
      const pemilik = token(kunci, "authenticated", "00000000-0000-0000-0000-00000000000" + n);
      const r = await baca("toko?select=slug,produk(nama)", pemilik);
      assert.equal(r.status, 200);
      const toko = await r.json();
      assert.equal(toko.length, 1);
      assert.equal(toko[0].slug, "uji-" + n);
      assert.ok(toko[0].produk.length > 0);
    }
    const backend = token(kunci, "service_role");
    const detail = await baca("pesanan?select=*,item:pesanan_item(*)&catatan=eq.paralel-2", backend);
    assert.equal(detail.status, 200);
    assert.equal((await detail.json())[0].item.length, 3);
    const jadwal = await baca("pesanan?select=id,tanggal_ambil,pelanggan!inner(kanal),pesanan_item!inner(cara_jual)" +
      "&status=in.(disetujui,selesai)&pelanggan.kanal=neq.uji&pesanan_item.cara_jual=eq.preorder", backend);
    assert.equal(jadwal.status, 200);
    const baris = await jadwal.json();
    assert.equal(baris.length, 2);
    assert.deepEqual(baris.map((p) => p.pesanan_item.length).sort(), [1, 2]);
    console.log("PostgREST: anon ditolak, dua pemilik terpisah, relasi item dan jadwal cocok.");
  } finally {
    server.kill();
    await tutup;
  }
}
