import "server-only";
import { randomUUID } from "node:crypto";
import type { Gambar } from "./gambar";
import { dbServer } from "./klien";

const BUCKET_BUKTI = "bukti";
const SATU_JAM_DETIK = 3600;

export async function simpanBuktiPrivat(
  tokoId: string,
  pesananId: string,
  { isi, ekstensi, mime }: Gambar,
): Promise<string> {
  const jalur = `${tokoId}/${pesananId}/${randomUUID()}.${ekstensi}`;
  const { error } = await dbServer().storage.from(BUCKET_BUKTI).upload(jalur, isi, { contentType: mime });
  if (error) throw new Error(`Mengunggah bukti: ${error.message}`);
  return jalur;
}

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
