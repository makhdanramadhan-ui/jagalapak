// Jalankan dari root ZTECH. Hanya untuk Docker lokal dan Supabase CLI 3.8.0.
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as jeda } from "node:timers/promises";

const mode = process.argv[2];
const versi = { transaksi: "fase-2.1", main: "7132469afb48263eaadb9bd19c1fe7f9c71752cf", kandidat: "67ef329d39a7c222c3fc8d0552a6beb4c27c9bbc" };
if (!Object.hasOwn(versi, mode) || process.env.VERCEL || process.env.VERCEL_ENV || process.env.NODE_ENV === "production") {
  throw new Error("Pilih main, kandidat atau transaksi di komputer lokal.");
}
const cli = process.env.SUPABASE_BIN || "supabase";
const env = { SUPABASE_TELEMETRY_DISABLED: "true" };
for (const k of ["PATH", "SystemRoot", "WINDIR", "ComSpec", "PATHEXT", "TEMP", "TMP", "USERPROFILE",
  "USERNAME", "HOME", "APPDATA", "LOCALAPPDATA", "NUMBER_OF_PROCESSORS", "ProgramFiles", "OS"]) {
  if (process.env[k]) env[k] = process.env[k];
}

// Status CLI memuat kredensial sementara. Jangan tulis stdout atau stderr mentah ke log.
function jalankan(program, args, cwd, input, tampil = false) {
  const r = spawnSync(program, args, { cwd, input, env, windowsHide: true, encoding: "utf8",
    stdio: tampil ? ["pipe", "inherit", "inherit"] : "pipe", maxBuffer: 32 * 1024 * 1024 });
  if (r.status !== 0) {
    throw new Error(`Langkah ${args[0]} gagal (kode ${r.status ?? r.error?.code}).`);
  }
  return r.stdout?.trim();
}
const folder = mkdtempSync(join(tmpdir(), "kuelola-p1-"));
const id = folder.split(/[\\/]/).at(-1).toLowerCase();
const lokal = (...args) => jalankan(cli, args, folder);
let mulai = false;
try {
  const host = jalankan("docker", ["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"], folder);
  if (!/^(npipe:\/\/\/\/\.\/pipe\/docker|unix:\/\/\/)/.test(host)) throw new Error("Docker harus lokal.");
  if (jalankan("docker", ["ps", "-a", "--filter", "name=" + id, "-q"], folder) ||
      jalankan("docker", ["volume", "ls", "--filter", "name=" + id, "-q"], folder)) {
    throw new Error("Nama proyek sementara sudah dipakai.");
  }
  if (lokal("--version") !== "3.8.0") throw new Error("Gunakan Supabase CLI 3.8.0.");
  lokal("init");
  const path = join(folder, "supabase", "config.jsonc");
  const config = readFileSync(path, "utf8").replace(/"project_id": "[^"]+"/, '"project_id": "' + id + '"')
    .replace(/"([a-z_]*port)": 5432(\d)/g, '"$1": 5742$2');
  if (!config.includes('"project_id": "' + id + '"') || !config.includes('"port": 57421')) {
    throw new Error("Format konfigurasi lokal berubah.");
  }
  writeFileSync(path, config);
  if (mode === "transaksi") {
    cpSync(join(process.cwd(), "supabase", "migrations"), join(folder, "supabase", "migrations"), { recursive: true });
  } else {
    const arsip = join(folder, "uji.tar");
    jalankan("git", ["archive", "-o", arsip, versi[mode], "supabase/migrations", "supabase/verifikasi.sql"], process.cwd());
    jalankan("tar", ["-xf", arsip], folder);
  }
  console.log("Memulai", id, mode, versi[mode]);
  mulai = true;
  // Biarkan proses boot lambat selesai. Jangan uji satu pun layanan sebelum statusnya sehat.
  lokal("start", "--ignore-health-check", "--exclude", "studio,postgres-meta,supavisor,vector,logflare,edge-runtime,imgproxy,mailpit");
  const layanan = ["db", "auth", "kong", "storage", "realtime", "rest"].map((n) => "supabase_" + n + "_" + id);
  const batas = Date.now() + 360_000;
  for (;;) {
    const status = jalankan("docker", ["inspect", "--format",
      "{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}", ...layanan], folder)
      .split(/\s+/);
    if (status.length === 6 && status.slice(0, 5).every((s) => s === "healthy") &&
        ["healthy", "running"].includes(status[5])) break;
    if (Date.now() > batas) throw new Error("Layanan Supabase belum sehat setelah waktu tunggu tambahan.");
    await jeda(5000);
  }
  if (mode === "transaksi") {
    const status = JSON.parse(lokal("status", "-o", "json"));
    if (status.API_URL !== "http://127.0.0.1:57421" || !status.SERVICE_ROLE_KEY) throw new Error("Target uji salah");
    env.NEXT_PUBLIC_SUPABASE_URL = status.API_URL;
    env.SUPABASE_SERVICE_ROLE_KEY = status.SERVICE_ROLE_KEY;
    if (!status.ANON_KEY) throw new Error("Kunci publik uji tidak ada");
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY = status.ANON_KEY;
    env.APP_URL = "http://localhost:3000";
    env.PROYEK_UJI = id;
    jalankan(process.execPath, ["node_modules/vitest/vitest.mjs", "run", "--mode", "transaksi"], process.cwd(), undefined, true);
  } else {
    const sql = readFileSync(join(folder, "supabase", "verifikasi.sql"), "utf8");
    const cek = jalankan("docker", ["exec", "-i", "supabase_db_" + id, "psql", "-XqAt", "-v", "ON_ERROR_STOP=1",
      "-U", "postgres", "-d", "postgres"], folder, sql);
    if (cek !== "t|t|t|t|t|t|t") throw new Error("Verifikasi SQL lokal belum lulus.");
    console.log("Verifikasi SQL 7/7");
    jalankan(process.execPath, [join(import.meta.dirname, "supabase-lokal.mjs"), mode], folder,
      lokal("status", "-o", "json"), true);
  }
} finally {
  if (mulai) lokal("stop", "--project-id", id, "--no-backup");
  rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
}
