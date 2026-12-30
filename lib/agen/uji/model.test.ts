import { afterEach, expect, it, vi } from "vitest";
import { panggilModel, penyediaDariEnv } from "../model";

const env = {
  NODE_ENV: "test",
  GEMINI_API_KEY: "g1, g2",
  GEMINI_MODEL: "besar,kecil",
  GROQ_API_KEY: "q1",
  GROQ_MODEL: "cadangan",
} as const;

afterEach(() => vi.unstubAllGlobals());

async function urutanPanggilan(jawab: (kunci: string, model: string) => number): Promise<string[]> {
  const panggilan: string[] = [];
  vi.stubGlobal("fetch", async (_: string, init: { body: string; headers: { Authorization: string } }) => {
    const kunci = init.headers.Authorization.replace("Bearer ", "");
    const { model } = JSON.parse(init.body);
    panggilan.push(`${model}/${kunci}`);
    const status = jawab(kunci, model);
    return Response.json({ choices: [{ message: { content: "ok" } }] }, { status });
  });
  await panggilModel(penyediaDariEnv(env), [{ role: "user", content: "halo" }], []);
  return panggilan;
}

it("memakai kunci berikutnya saat kuota satu kunci habis", async () => {
  expect(await urutanPanggilan((kunci) => (kunci === "g1" ? 429 : 200))).toEqual(["besar/g1", "besar/g2"]);
});

it("langsung pindah model saat server model penuh", async () => {
  expect(await urutanPanggilan((_, model) => (model === "besar" ? 503 : 200))).toEqual(["besar/g1", "kecil/g1"]);
});

it("memakai Groq setelah semua kunci Gemini habis", async () => {
  expect(await urutanPanggilan((kunci) => (kunci.startsWith("g") ? 429 : 200))).toEqual([
    "besar/g1",
    "besar/g2",
    "kecil/g1",
    "kecil/g2",
    "cadangan/q1",
  ]);
});
