import "server-only";
import { dbServer } from "./klien";

const BUCKET_BUKTI = "bukti";
const SATU_JAM_DETIK = 3600;

export async function alamatBukti(tokoId: string, pesananId: string, foto: string | null): Promise<string | null> {
  const folder = `${tokoId}/${pesananId}/`;
  if (!foto?.startsWith(folder) || !/^[\w-]+\.(jpg|jpeg|png|webp)$/i.test(foto.slice(folder.length))) return null;
  const { data } = await dbServer().storage.from(BUCKET_BUKTI).createSignedUrl(foto, SATU_JAM_DETIK);
  return data?.signedUrl ?? null;
}
