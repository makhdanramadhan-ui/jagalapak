import { setTimeout as tunggu } from "node:timers/promises";
import { z } from "zod";

const BATAS_WAKTU_MS = 12_000;
const BATAS_PERCOBAAN = 2;
const JEDA_COBA_LAGI_MS = 2_000;
const STATUS_MASALAH_KUNCI = [401, 403, 429];

export type Penyedia = {
  nama: string;
  url: string;
  kunci: string;
  model: string;
  simpanJejakPikir: boolean;
};

const skemaPanggilan = z.object({
  id: z.string(),
  type: z.literal("function").default("function"),
  function: z.object({ name: z.string(), arguments: z.string() }),
  extra_content: z.unknown().optional(),
});

const skemaBalasan = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.string().nullish(),
          tool_calls: z.array(skemaPanggilan).nullish(),
        }),
      }),
    )
    .min(1),
});

export type PanggilanAlat = z.infer<typeof skemaPanggilan>;

export type PesanModel =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string; tool_calls?: PanggilanAlat[] }
  | { role: "tool"; tool_call_id: string; content: string };

export type DefinisiAlat = {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
};

export type BalasanModel = { isi: string; panggilan: PanggilanAlat[]; penyedia: Penyedia };

class GalatHttp extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
    this.name = "GalatHttp";
  }
}

export class ModelTidakTersedia extends Error {
  constructor(readonly penyebab: string[]) {
    super(`Semua model gagal: ${penyebab.join("; ")}`);
    this.name = "ModelTidakTersedia";
  }
}

function pisahKoma(teks: string): string[] {
  return teks
    .split(",")
    .map((bagian) => bagian.trim())
    .filter(Boolean);
}

export function penyediaDariEnv(env: NodeJS.ProcessEnv = process.env): Penyedia[] {
  const susun = (nama: string, url: string, kunci = "", model = "", simpanJejakPikir = false) =>
    pisahKoma(model).flatMap((m) =>
      pisahKoma(kunci).map((k) => ({ nama, url, kunci: k, model: m, simpanJejakPikir })),
    );

  return [
    ...susun(
      "gemini",
      "https://generativelanguage.googleapis.com/v1beta/openai",
      env.GEMINI_API_KEY,
      env.GEMINI_MODEL,
      true,
    ),
    ...susun("groq", "https://api.groq.com/openai/v1", env.GROQ_API_KEY, env.GROQ_MODEL),
  ];
}

function hanyaHurufLatin(teks: string): string {
  return teks.replace(/[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/gu, "").trim();
}

function sesuaikanPesan(pesan: PesanModel[], penyedia: Penyedia): PesanModel[] {
  if (penyedia.simpanJejakPikir) return pesan;
  return pesan.map((p) =>
    p.role === "assistant" && p.tool_calls
      ? {
          ...p,
          tool_calls: p.tool_calls.map((t) => ({ id: t.id, type: t.type, function: t.function })),
        }
      : p,
  );
}

async function panggilPenyedia(
  penyedia: Penyedia,
  pesan: PesanModel[],
  alat: DefinisiAlat[],
): Promise<BalasanModel> {
  const respons = await fetch(`${penyedia.url}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${penyedia.kunci}` },
    body: JSON.stringify({
      model: penyedia.model,
      messages: sesuaikanPesan(pesan, penyedia),
      tools: alat,
      reasoning_effort: "low",
      stream: false,
    }),
    signal: AbortSignal.timeout(BATAS_WAKTU_MS),
  });
  if (!respons.ok) throw new GalatHttp(respons.status);

  const { message } = skemaBalasan.parse(await respons.json()).choices[0];
  return { isi: hanyaHurufLatin(message.content ?? ""), panggilan: message.tool_calls ?? [], penyedia };
}

export async function panggilModel(
  daftarPenyedia: Penyedia[],
  pesan: PesanModel[],
  alat: DefinisiAlat[],
): Promise<BalasanModel> {
  const penyebab: string[] = [];
  for (let percobaan = 0; percobaan < BATAS_PERCOBAAN; percobaan += 1) {
    if (percobaan > 0) await tunggu(JEDA_COBA_LAGI_MS);
    const modelBermasalah = new Set<string>();
    for (const penyedia of daftarPenyedia) {
      if (modelBermasalah.has(penyedia.model)) continue;
      try {
        return await panggilPenyedia(penyedia, pesan, alat);
      } catch (galat) {
        const kunciBermasalah = galat instanceof GalatHttp && STATUS_MASALAH_KUNCI.includes(galat.status);
        if (!kunciBermasalah) modelBermasalah.add(penyedia.model);
        penyebab.push(`${penyedia.model}: ${galat instanceof Error ? galat.message : String(galat)}`);
      }
    }
  }
  throw new ModelTidakTersedia(penyebab);
}
