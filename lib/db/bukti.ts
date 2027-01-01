import "server-only";
import { dbServer } from "./klien";

const BUCKET_BUKTI = "bukti";
const SATU_JAM_DETIK = 3600;

export async function alamatBukti(foto: string | null): Promise<string | null> {
  if (!foto) return null;
  const { data } = await dbServer().storage.from(BUCKET_BUKTI).createSignedUrl(foto, SATU_JAM_DETIK);
  return data?.signedUrl ?? null;
}
