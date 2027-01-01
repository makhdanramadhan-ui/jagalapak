// Hanya snapshot Git yang sudah di-commit. Jalankan dari root repo dengan Node 24.
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const main = "7132469afb48263eaadb9bd19c1fe7f9c71752cf";
const pembayaran = "67ef329d39a7c222c3fc8d0552a6beb4c27c9bbc";
const mode = process.argv[2];
if (!["main", "kandidat"].includes(mode) || process.versions.node.split(".")[0] !== "24") {
  throw new Error("Gunakan Node 24 dan pilih main atau kandidat.");
}
if (process.env.VERCEL || process.env.VERCEL_ENV || process.env.NODE_ENV === "production") {
  throw new Error("Pengujian ini khusus komputer lokal.");
}
const kandidat = mode === "kandidat";
const kode = kandidat ? execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim() : main;
const basisSql = kandidat ? pembayaran : main;
const folder = mkdtempSync(join(tmpdir(), "kuelola-fase1-"));
const env = {};
for (const k of ["Path", "SystemRoot", "WINDIR", "ComSpec", "PATHEXT", "TEMP", "TMP", "USERPROFILE",
  "USERNAME", "HOME", "APPDATA", "LOCALAPPDATA", "NUMBER_OF_PROCESSORS", "ProgramFiles", "OS"]) {
  if (process.env[k]) env[k] = process.env[k];
}
if (process.platform !== "win32") env.PATH = process.env.PATH;
env.NEXT_TELEMETRY_DISABLED = "1";
env.npm_config_userconfig = join(folder, "kosong.npmrc");

function salin(ref, berkas) {
  const tar = join(folder, "sumber.tar");
  execFileSync("git", ["archive", "--format=tar", "-o", tar, ref, ...berkas]);
  execFileSync("tar", ["-xf", tar], { cwd: folder, env });
}

function periksa(program, args, tambahan = {}) {
  console.log("\n>", program, ...args);
  const hasil = spawnSync(program, args, {
    cwd: folder, stdio: "inherit", windowsHide: true, env: { ...env, ...tambahan },
  });
  if (hasil.error) console.error(hasil.error.message);
  if (hasil.status !== 0) process.exitCode = 1;
  return hasil.status === 0;
}

function npm(...args) {
  return process.platform === "win32"
    ? periksa("cmd.exe", ["/d", "/c", "npm.cmd", ...args])
    : periksa("npm", args);
}

try {
  console.log("Kode", kode, "SQL dan kontrak lama", basisSql);
  salin(kode, ["app", "components", "lib", "public", "supabase/contoh/foto", "package.json", "package-lock.json",
    "eslint.config.mjs", "next.config.ts", "proxy.ts", "tsconfig.json", "vitest.config.mts"]);
  salin(basisSql, ["supabase/migrations", "supabase/uji", "supabase/verifikasi.sql", "docs/kontrak.md"]);
  if (kandidat) salin(kode, ["scripts/fase-1"]);
  periksa(process.execPath, ["supabase/uji/jalankan.mjs"], {
    PG_BIN: process.env.PG_BIN ?? "",
    POSTGREST_BIN: process.env.POSTGREST_BIN ?? "",
  });

  // Izinkan pengambilan paket lockfile hanya bila opsi ini diminta.
  const cache = process.argv.includes("--isi-cache") ? "--prefer-offline" : "--offline";
  if (!process.argv.includes("--sql") && npm("ci", cache, "--ignore-scripts", "--no-audit", "--no-fund")) {
    env.npm_config_offline = "true";
    env.NODE_OPTIONS = "--import=" + new URL("./lokal.mjs", import.meta.url).href;
    if (kandidat) {
      periksa(process.execPath, ["--test", "scripts/fase-1/kontrak.test.mjs"], {
        KUELOLA_PROFIL_WAKTU: "uji_cepat",
      });
    }
    for (const skrip of ["lint", "typecheck", "test"]) npm("run", skrip);
    env.NEXT_FONT_GOOGLE_MOCKED_RESPONSES = join(folder, "font.cjs");
    copyFileSync(new URL("./font.cjs", import.meta.url), env.NEXT_FONT_GOOGLE_MOCKED_RESPONSES);
    if (npm("run", "build") && kandidat) periksa(process.execPath, ["scripts/fase-1/http.mjs"]);
  }
} finally {
  rmSync(folder, { recursive: true, force: true, maxRetries: 4 });
}
