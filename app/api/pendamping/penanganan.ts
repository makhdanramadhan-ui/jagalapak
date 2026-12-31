import { z } from "zod";
import { bacaPendampingan, BATAS_PANJANG_PESAN, kirimKePendamping, TerlaluSering } from "@/lib/agen";

const skemaPesan = z.object({ pesan: z.string().trim().min(1).max(BATAS_PANJANG_PESAN) });

export function gagal(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message } }, { status });
}

export async function tampilkanPendampingan(tokoId: string): Promise<Response> {
  return Response.json({ data: await bacaPendampingan(tokoId) });
}

export async function terimaPesanPenjual(tokoId: string, request: Request): Promise<Response> {
  const masukan = skemaPesan.safeParse(await request.json().catch(() => null));
  if (!masukan.success) {
    return gagal(400, "masukan_tidak_valid", "Pesannya kosong atau terlalu panjang. Coba tulis lebih singkat ya, Kak.");
  }
  try {
    return Response.json({ data: await kirimKePendamping({ tokoId, pesan: masukan.data.pesan }) });
  } catch (galat) {
    if (galat instanceof TerlaluSering) return gagal(429, "terlalu_sering", galat.message);
    throw galat;
  }
}
