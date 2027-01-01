// Gunakan hanya di salinan sementara setelah build berhasil.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { setTimeout as tunggu } from "node:timers/promises";

assert.equal(existsSync(".env.local"), false);
assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL, undefined);
const socket = createServer();
await new Promise((ok, gagal) => socket.once("error", gagal).listen(0, "127.0.0.1", ok));
const { port } = socket.address();
await new Promise((ok) => socket.close(ok));

const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)], {
  windowsHide: true, stdio: "inherit", timeout: 60_000,
});
const baca = (path, method = "GET") => fetch(`http://127.0.0.1:${port}${path}`, {
  method, redirect: "error", signal: AbortSignal.timeout(5000),
});

try {
  let halaman;
  for (let i = 0; i < 80; i++) {
    assert.equal(server.exitCode, null);
    try {
      halaman = await baca("/");
      break;
    } catch (err) {
      if (err.cause?.code !== "ECONNREFUSED") throw err;
      await tunggu(250);
    }
  }
  assert.equal(halaman?.status, 200);
  assert.match(await halaman.text(), /Kuelola/i);
  assert.equal((await baca("/api/health")).status, 503);
  assert.equal((await baca("/api/pemicu", "POST")).status, 404);
  console.log("HTTP lokal lulus. Beranda 200, health tanpa konfigurasi 503, pemicu tanpa header 404.");
} finally {
  server.kill();
}
