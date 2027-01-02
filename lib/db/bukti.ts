import "server-only";
import { dbServer } from "./klien";

const BUCKET_BUKTI = "bukti";
const SATU_JAM_DETIK = 3600;

export async function alamatBukti(
  tokoId: string,
  pesananId: string,
  foto: string | null,
  pesanId?: string | null,
): Promise<string | null> {
  const folderPesanan = `${tokoId}/${pesananId}/`;
  const folderPesan = pesanId ? `${tokoId}/${pesanId}/` : null;
  const folder = foto?.startsWith(folderPesanan)
    ? folderPesanan
    : folderPesan && foto?.startsWith(folderPesan)
      ? folderPesan
      : null;
  if (!folder || !foto || !/^[\w-]+\.(jpg|jpeg|png|webp)$/i.test(foto.slice(folder.length))) return null;
  const { data } = await dbServer().storage.from(BUCKET_BUKTI).createSignedUrl(foto, SATU_JAM_DETIK);
  return data?.signedUrl ?? null;
}
