import { z } from "zod";

const BATAS_BYTE = 1000;

export type PesanInstagram = {
  id: string;
  waktu: string;
  dari: string;
  nama: string | undefined;
  teks: string | null;
  foto: string | undefined;
};

const skemaPercakapan = z.object({
  data: z.array(
    z.object({
      messages: z
        .object({
          data: z.array(
            z.object({
              id: z.string(),
              created_time: z.string(),
              from: z.object({ id: z.string(), username: z.string().optional() }).optional(),
              message: z.string().optional(),
              attachments: z
                .object({ data: z.array(z.object({ image_data: z.object({ url: z.string() }).optional() })) })
                .optional(),
            }),
          ),
        })
        .optional(),
    }),
  ),
});

export function pesanMasuk(isi: unknown, akunToko: string, sejak: Date): PesanInstagram[] {
  return skemaPercakapan
    .parse(isi)
    .data.flatMap((percakapan) => percakapan.messages?.data ?? [])
    .filter((pesan) => pesan.from && pesan.from.id !== akunToko && new Date(pesan.created_time) >= sejak)
    .sort((a, b) => Date.parse(a.created_time) - Date.parse(b.created_time))
    .map((pesan) => ({
      id: pesan.id,
      waktu: new Date(pesan.created_time).toISOString(),
      dari: pesan.from!.id,
      nama: pesan.from!.username,
      teks: pesan.message || null,
      foto: pesan.attachments?.data.find((l) => l.image_data)?.image_data?.url,
    }));
}

export function potongPesan(isi: string): string[] {
  const potongan: string[] = [];
  let sekarang = "";
  for (const kata of isi.split(/(?<=\s)/)) {
    if (sekarang && Buffer.byteLength(sekarang + kata) > BATAS_BYTE) {
      potongan.push(sekarang.trimEnd());
      sekarang = "";
    }
    sekarang += kata;
  }
  if (sekarang.trim()) potongan.push(sekarang.trimEnd());
  return potongan;
}
