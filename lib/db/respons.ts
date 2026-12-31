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
      { error: { code: "gangguan", message: "Sedang ada gangguan. Coba lagi sebentar lagi ya, Kak." } },
      { status: 500 },
    );
  }
}

export function untukPenjual<P = object>(
  jalankan: (toko: Toko, request: Request, params: P) => Promise<unknown>,
): (request: Request, konteks: Konteks<P>) => Promise<Response> {
  return (request, { params }) => jawab(async () => jalankan(await ambilTokoSaya(), request, await params));
}

export function periksa<S extends z.ZodType>(skema: S, masukan: unknown): z.output<S> {
  const hasil = skema.safeParse(masukan);
  if (!hasil.success) throw new GalatApi("masukan_tidak_valid");
  return hasil.data;
}

export async function bacaBody<S extends z.ZodType>(request: Request, skema: S): Promise<z.output<S>> {
  return periksa(skema, await request.json().catch(() => null));
}

export function idSah(id: string): string {
  if (!z.uuid().safeParse(id).success) throw new GalatApi("tidak_ditemukan");
  return id;
}
