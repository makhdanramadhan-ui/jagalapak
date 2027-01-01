// Menyiapkan koneksi Next.js hanya untuk stack Docker persisten milik repo ini.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { setTimeout as jeda } from "node:timers/promises";

if (process.env.VERCEL || process.env.VERCEL_ENV || process.env.NODE_ENV === "production") {
  throw new Error("Khusus development lokal.");
}
const target = "http://127.0.0.1:54321";
const cli = process.env.SUPABASE_BIN || "supabase";
const env = { SUPABASE_TELEMETRY_DISABLED: "true" };
for (const k of ["PATH", "SystemRoot", "WINDIR", "ComSpec", "PATHEXT", "TEMP", "TMP", "USERPROFILE",
  "USERNAME", "HOME", "APPDATA", "LOCALAPPDATA", "NUMBER_OF_PROCESSORS", "ProgramFiles", "OS"]) {
  if (process.env[k]) env[k] = process.env[k];
}
function exec(file, ...args) {
  const hasil = spawnSync(file, args, { env, windowsHide: true, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
  if (hasil.status !== 0) throw new Error("Gagal menjalankan " + file + " " + args[0] + ". Periksa Docker dan CLI.");
  return hasil.stdout.trim();
}
const cfg = JSON.parse(readFileSync("supabase/config.jsonc", "utf8"));
if (cfg.project_id !== "kuelola-dev" || cfg.api.port !== 54321 ||
    !/^(npipe:\/\/\/\/\.\/pipe\/docker|unix:\/\/\/)/.test(exec("docker", "context", "inspect", "--format", "{{.Endpoints.docker.Host}}"))) {
  throw new Error("Proyek atau Docker bukan target development lokal.");
}
const file = ".env.local";
exec("git", "check-ignore", file);
if (!process.argv.includes("--hubungkan")) {
  console.log("Memulai Supabase Docker kuelola-dev tanpa reset.");
  exec(cli, "start", "--ignore-health-check", "--exclude",
    "studio,postgres-meta,supavisor,vector,logflare,edge-runtime,imgproxy,mailpit");
}
const batas = Date.now() + 360000;
for (;;) {
  const layanan = ["db", "kong", "auth", "storage", "realtime"].map((s) => "supabase_" + s + "_kuelola-dev");
  const status = exec("docker", "inspect", "--format", "{{.State.Health.Status}}", ...layanan).split(/\s+/);
  if (status.length === layanan.length && status.every((s) => s === "healthy")) break;
  if (Date.now() > batas) throw new Error("Layanan lokal belum sehat.");
  await jeda(5000);
}
const info = JSON.parse(exec(cli, "status", "-o", "json"));
if (info.API_URL !== target || !info.ANON_KEY || !info.SERVICE_ROLE_KEY || info.ANON_KEY === info.SERVICE_ROLE_KEY) {
  throw new Error("Alamat atau kunci Docker tidak sesuai.");
}
for (const [path, apikey] of [["/auth/v1/settings", info.ANON_KEY], ["/rest/v1/", info.SERVICE_ROLE_KEY]]) {
  const res = await fetch(target + path, { headers: { apikey }, redirect: "error", signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error("API Docker belum siap, HTTP " + res.status);
}
const lama = existsSync(file) ? readFileSync(file, "utf8") : "";
const akhir = lama.includes("\r\n") ? "\r\n" : "\n";
let baru = lama;
const nilai = {
  NEXT_PUBLIC_SUPABASE_URL: target,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: info.ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY: info.SERVICE_ROLE_KEY,
};
for (const [nama, isi] of Object.entries(nilai)) {
  const pola = new RegExp("^[ \\t]*(?:export[ \\t]+)?" + nama + "[ \\t]*=[^\\r\\n]*", "gm");
  const baris = nama + "=" + isi;
  if (baru.match(pola)) baru = baru.replace(pola, () => baris);
  else baru += (baru && !baru.endsWith("\n") ? akhir : "") + baris + akhir;
}
const sesudah = parseEnv(baru);
for (const [k, v] of Object.entries({ ...parseEnv(lama), ...nilai })) {
  if (sesudah[k] !== v) throw new Error("Format env tidak aman untuk diperbarui.");
}
if (baru !== lama) {
  const temp = file + "." + process.pid;
  writeFileSync(temp, baru, { mode: 0o600, flag: "wx" });
  renameSync(temp, file);
}
console.log("Auth dan REST lokal siap. .env.local terhubung ke " + target);
