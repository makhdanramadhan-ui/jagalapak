import "server-only";
import { createHash } from "node:crypto";
import { GalatApi, hasilWajib } from "./galat";
import { dbServer } from "./klien";

export async function wajibKuota(kunci: string, batas: number, jendelaDetik: number): Promise<void> {
  const boleh = hasilWajib<boolean>(
    await dbServer().rpc("pakai_kuota", { p_kunci: kunci, p_batas: batas, p_jendela_detik: jendelaDetik }),
    "Memeriksa batas permintaan",
  );
  if (!boleh) throw new GalatApi("kuota_habis", undefined, jendelaDetik);
}

export function sidikIp(request: Request): string {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "lokal";
  return createHash("sha256").update(ip).digest("hex").slice(0, 32);
}
