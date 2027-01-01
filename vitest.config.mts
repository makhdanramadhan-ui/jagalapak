import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

export default defineConfig(({ mode }) => ({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  envDir: mode === "transaksi" ? false : undefined,
  test:
    mode === "transaksi"
      ? { include: ["scripts/fase-2/*.integrasi.ts"], testTimeout: 120_000, fileParallelism: false }
      : mode === "model"
      ? { include: ["lib/**/*.model.ts"], env: loadEnv("", process.cwd(), ""), testTimeout: 120_000, fileParallelism: false }
      : { include: ["lib/**/*.test.ts", "app/**/*.test.ts"] },
}));
