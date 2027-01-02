import "server-only";
import { prosesKiriman } from "@/lib/kiriman";
import type { Pelanggan, Percakapan, Pesan } from "@/lib/tipe";
import { hasilWajib } from "./galat";
import { dbServer } from "./klien";
import { rpcV2 } from "./v2";

const BATAS_PELANGGAN = 100;
const BATAS_PESAN = 60;

type BarisPercakapan = Pelanggan & { pesan: Pesan[] };

const KOLOM_PELANGGAN = "id, toko_id, kanal, id_kanal, nama, perlu_dibalas, mode_percakapan, manual_sampai, balasan_penjual_pada";
const KOLOM_PESAN = "id, pelanggan_id, arah, isi, wa_message_id, foto_url, status_kirim, dibuat_pada";

function kueriPercakapan(tokoId: string) {
  return dbServer()
    .from("pelanggan")
    .select(`${KOLOM_PELANGGAN}, pesan!pesan_pelanggan_id_fkey!inner(${KOLOM_PESAN})`)
    .eq("toko_id", tokoId)
    .order("perlu_dibalas", { ascending: false })
    .order("pesan_terakhir_pada", { ascending: false, nullsFirst: false })
    .order("id")
    .order("dibuat_pada", { referencedTable: "pesan", ascending: false })
    .limit(BATAS_PESAN, { referencedTable: "pesan" });
}

function susun({ pesan, ...pelanggan }: BarisPercakapan): Percakapan {
  return {
    pelanggan,
    pesan: pesan.toReversed(),
    mode_percakapan: pelanggan.mode_percakapan ?? (pelanggan.perlu_dibalas ? "menunggu_penjual" : "ai"),
    manual_sampai: pelanggan.manual_sampai ?? null,
  };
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

export async function balasPelanggan(tokoId: string, pelangganId: string, isi: string, kunci: string): Promise<Percakapan> {
  await rpcV2("kirim_balasan_v3", {
    p_toko_id: tokoId,
    p_pelanggan_id: pelangganId,
    p_isi: isi,
    p_kunci: kunci,
  }, "Mengantrekan balasan");
  await prosesKiriman().catch(() => {});
  return susun(
    hasilWajib(await kueriPercakapan(tokoId).eq("id", pelangganId).maybeSingle<BarisPercakapan>(), "Membaca percakapan"),
  );
}
