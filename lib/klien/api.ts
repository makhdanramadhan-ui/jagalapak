export class GalatPermintaan extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "GalatPermintaan";
  }
}

const PESAN_PUTUS = "Internetnya sedang putus. Periksa sambungan, lalu coba lagi.";

async function kirimPermintaan(alamat: string, opsi?: RequestInit): Promise<Response> {
  try {
    return await fetch(alamat, opsi);
  } catch {
    throw new GalatPermintaan(0, PESAN_PUTUS);
  }
}

export async function api<T>(alamat: string, opsi?: RequestInit): Promise<T> {
  const respons = await kirimPermintaan(alamat, opsi);
  const isi: { data?: T; error?: { message: string } } | null = await respons.json().catch(() => null);
  if (respons.ok && isi && "data" in isi) return isi.data as T;
  if (respons.status === 401 && !location.pathname.startsWith("/masuk")) {
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    location.assign(`/masuk?lanjut=${encodeURIComponent(location.pathname)}`);
  }
  throw new GalatPermintaan(respons.status, isi?.error?.message ?? "Sedang ada gangguan. Coba lagi sebentar lagi.");
}

export function kirim<T>(
  metode: "POST" | "PATCH" | "PUT" | "DELETE",
  alamat: string,
  isi?: object | FormData,
  kunci?: string,
): Promise<T> {
  const headers: Record<string, string> = { "Idempotency-Key": kunci ?? crypto.randomUUID() };
  const adalahForm = typeof FormData !== "undefined" && isi instanceof FormData;
  if (isi && !adalahForm) headers["Content-Type"] = "application/json";
  return api<T>(alamat, {
    method: metode,
    headers,
    body: !isi ? undefined : adalahForm ? isi : JSON.stringify(isi),
  });
}

export function pesanGalat(galat: unknown): string {
  return galat instanceof Error ? galat.message : "Sedang ada gangguan. Coba lagi sebentar lagi.";
}
