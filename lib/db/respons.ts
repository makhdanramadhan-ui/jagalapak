import { z } from "zod";
import type { Toko } from "@/lib/tipe";
import { ambilTokoSaya } from ".";
import { GalatApi } from "./galat";

type Konteks<P> = { params: Promise<P> };

export async function jawab(jalankan: () => Promise<unknown>): Promise<Response> {
  const headers = new Headers({ "Cache-Control": "private, no-store" });
  try {
    return Response.json({ data: await jalankan() }, { headers });
  } catch (galat) {
    if (galat instanceof GalatApi) {
      if (galat.status === 429) headers.set("Retry-After", String(galat.tungguDetik ?? 60));
      return Response.json({ error: { code: galat.code, message: galat.message } }, { status: galat.status, headers });
    }
    console.error("Permintaan gagal diproses");
    return Response.json(
      { error: { code: "gangguan", message: "Sedang ada gangguan. Coba lagi sebentar lagi." } },
      { status: 500, headers },
    );
  }
}

export function periksaAsal(request: Request) {
  if (["GET", "HEAD"].includes(request.method)) return;
  if (request.headers.get("origin") !== new URL(request.url).origin) throw new GalatApi("asal_ditolak");
}

export async function formulirFoto(request: Request) {
  const data = await request.formData().catch(() => null);
  if (!data || [...data.keys()].join() !== "foto") throw new GalatApi("masukan_tidak_valid");
  return data.get("foto");
}

export function untukPenjual<P = object>(
  jalankan: (toko: Toko, request: Request, params: P) => Promise<unknown>,
): (request: Request, konteks: Konteks<P>) => Promise<Response> {
  return (request, { params }) =>
    jawab(async () => {
      periksaAsal(request);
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
