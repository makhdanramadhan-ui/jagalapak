import { z } from "zod";
import type { Toko } from "@/lib/tipe";
import { ambilTokoSaya } from ".";
import { GalatApi } from "./galat";

type Konteks<P> = { params: Promise<P> };

export async function jawab(jalankan: () => Promise<unknown>): Promise<Response> {
  try {
    return Response.json({ data: await jalankan() });
  } catch (galat) {
    if (galat instanceof GalatApi) {
      return Response.json({ error: { code: galat.code, message: galat.message } }, { status: galat.status });
    }
    console.error(galat);
    return Response.json(
      { error: { code: "gangguan", message: "Sedang ada gangguan. Coba lagi sebentar lagi." } },
      { status: 500 },
    );
  }
}

export function untukPenjual<P = object>(
  jalankan: (toko: Toko, request: Request, params: P) => Promise<unknown>,
): (request: Request, konteks: Konteks<P>) => Promise<Response> {
  return (request, { params }) =>
    jawab(async () => {
      if (request.method !== "GET" && request.method !== "HEAD") {
        const asal = request.headers.get("origin");
        if (asal !== null && asal !== new URL(request.url).origin) throw new GalatApi("asal_ditolak");
      }
      return jalankan(await ambilTokoSaya(), request, await params);
    });
}

export function periksa<S extends z.ZodType>(skema: S, masukan: unknown): z.output<S> {
  const ketat = skema instanceof z.ZodObject ? skema.strict() : skema;
  const hasil = ketat.safeParse(masukan);
  if (!hasil.success) throw new GalatApi("masukan_tidak_valid");
  return hasil.data as z.output<S>;
}

export async function bacaBody<S extends z.ZodType>(request: Request, skema: S): Promise<z.output<S>> {
  return periksa(skema, await request.json().catch(() => null));
}

export function idSah(id: string): string {
  if (!z.uuid().safeParse(id).success) throw new GalatApi("tidak_ditemukan");
  return id;
}

export const skemaVersi = z.number().int().min(1);

export function kunciIdempotensi(request: Request): string {
  const kunci = request.headers.get("idempotency-key");
  if (!kunci) throw new GalatApi("kunci_wajib");
  if (!z.uuid().safeParse(kunci).success) throw new GalatApi("kunci_wajib");
  return kunci;
}

export function versiWajib(isi: { versi?: number }): number {
  if (isi.versi === undefined) throw new GalatApi("versi_wajib");
  return isi.versi;
}
