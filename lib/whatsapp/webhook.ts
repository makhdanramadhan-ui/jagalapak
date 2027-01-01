import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

export type PesanWhatsApp = {
  phoneNumberId: string;
  dari: string;
  nama: string | undefined;
  id: string;
  waktu?: string;
  mediaId?: string;
  teks: string | null;
};

const skemaPayload = z.object({
  entry: z.array(
    z.object({
      changes: z.array(
        z.object({
          value: z.object({
            metadata: z.object({ phone_number_id: z.string() }).optional(),
            contacts: z
              .array(z.object({ wa_id: z.string().optional(), profile: z.object({ name: z.string() }).optional() }))
              .optional(),
            messages: z
              .array(
                z.object({
                  id: z.string(),
                  from: z.string(),
                  type: z.string(),
                  timestamp: z.string().regex(/^\d{10}$/).optional(),
                  image: z.object({ id: z.string().regex(/^\d+$/) }).optional().catch(undefined),
                  text: z.object({ body: z.string() }).optional(),
                }),
              )
              .optional(),
          }),
        }),
      ),
    }),
  ),
});

export function tandaTanganSah(isi: string, tandaTangan: string | null, rahasia: string): boolean {
  const harapan = Buffer.from(`sha256=${createHmac("sha256", rahasia).update(isi).digest("hex")}`);
  const diterima = Buffer.from(tandaTangan ?? "");
  return harapan.length === diterima.length && timingSafeEqual(harapan, diterima);
}

export function pesanDariPayload(payload: unknown): PesanWhatsApp[] {
  const hasil = skemaPayload.safeParse(payload);
  if (!hasil.success) return [];
  return hasil.data.entry
    .flatMap((entri) => entri.changes)
    .flatMap(({ value }) =>
      (value.messages ?? []).flatMap((pesan) => {
        if (!value.metadata || pesan.type === "reaction") return [];
        return {
          phoneNumberId: value.metadata.phone_number_id,
          dari: pesan.from,
          nama: value.contacts?.find((k) => k.wa_id === pesan.from)?.profile?.name,
          id: pesan.id,
          waktu: pesan.timestamp && new Date(Number(pesan.timestamp) * 1000).toISOString(),
          mediaId: pesan.type === "image" ? pesan.image?.id : undefined,
          teks: pesan.text?.body ?? null,
        };
      }),
    );
}
