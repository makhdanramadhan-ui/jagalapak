import "server-only";
import type { Pelanggan, Percakapan, Pesan } from "@/lib/tipe";
import { kirimPesan } from "@/lib/whatsapp";
import { hasilWajib } from "./galat";
import { dbServer } from "./klien";

const BATAS_PELANGGAN = 100;
const BATAS_PESAN = 60;

type BarisPercakapan = Pelanggan & { pesan: Pesan[] };

function kueriPercakapan(tokoId: string) {
  return dbServer()
    .from("pelanggan")
    .select("*, pesan!pesan_pelanggan_id_fkey!inner(*)")
    .eq("toko_id", tokoId)
    .order("dibuat_pada", { referencedTable: "pesan", ascending: false })
    .limit(BATAS_PESAN, { referencedTable: "pesan" });
}

function susun({ pesan, ...pelanggan }: BarisPercakapan): Percakapan {
  return { pelanggan, pesan: pesan.toReversed() };
}

export async function daftarPercakapan(tokoId: string, hanyaPerluDibalas: boolean): Promise<Percakapan[]> {
  const kueri = kueriPercakapan(tokoId).limit(BATAS_PELANGGAN);
  const baris: BarisPercakapan[] = hasilWajib(
    await (hanyaPerluDibalas ? kueri.eq("perlu_dibalas", true) : kueri),
    "Membaca percakapan",
  );
  const terakhir = (p: Percakapan) => p.pesan.at(-1)?.dibuat_pada ?? "";
  return baris
    .map(susun)
    .sort(
      (a, b) =>
        Number(b.pelanggan.perlu_dibalas) - Number(a.pelanggan.perlu_dibalas) ||
        terakhir(b).localeCompare(terakhir(a)),
    );
}

export async function balasPelanggan(tokoId: string, pelangganId: string, isi: string): Promise<Percakapan> {
  const db = dbServer();
  hasilWajib(
    await db.from("pelanggan").select("id").eq("toko_id", tokoId).eq("id", pelangganId).maybeSingle<{ id: string }>(),
    "Membaca pelanggan",
  );
  await kirimPesan({ pelangganId, isi });
  hasilWajib(
    await db.from("pelanggan").update({ perlu_dibalas: false }).eq("id", pelangganId).select("id"),
    "Menandai sudah dibalas",
  );
  return susun(
    hasilWajib(await kueriPercakapan(tokoId).eq("id", pelangganId).maybeSingle<BarisPercakapan>(), "Membaca percakapan"),
  );
}
