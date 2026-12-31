import { z } from "zod";
import { ModelTidakTersedia, type Penyedia } from "./model";

const BATAS_WAKTU_MS = 25_000;

const skemaBalasan = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string() }) })).min(1),
});

export type GambarModel = { isi: Uint8Array; mime: string };

export async function lihatGambar<S extends z.ZodType>(
  daftarPenyedia: Penyedia[],
  { isi, mime }: GambarModel,
  perintah: string,
  skema: S,
): Promise<z.output<S>> {
  const url = `data:${mime};base64,${Buffer.from(isi).toString("base64")}`;
  const schema: Record<string, unknown> = { ...z.toJSONSchema(skema) };
  delete schema.$schema;
  const penyebab: string[] = [];
  for (const penyedia of daftarPenyedia.filter((p) => p.nama === "gemini")) {
    try {
      const respons = await fetch(`${penyedia.url}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${penyedia.kunci}` },
        body: JSON.stringify({
          model: penyedia.model,
          messages: [
            { role: "system", content: perintah },
            { role: "user", content: [{ type: "image_url", image_url: { url } }] },
          ],
          response_format: { type: "json_schema", json_schema: { name: "hasil", schema, strict: true } },
          reasoning_effort: "low",
        }),
        signal: AbortSignal.timeout(BATAS_WAKTU_MS),
      });
      if (!respons.ok) throw new Error(`HTTP ${respons.status}`);
      return skema.parse(JSON.parse(skemaBalasan.parse(await respons.json()).choices[0].message.content));
    } catch (galat) {
      penyebab.push(`${penyedia.model}: ${galat instanceof Error ? galat.message : String(galat)}`);
    }
  }
  throw new ModelTidakTersedia(penyebab);
}
