import { z } from "zod";
import { GalatAlat } from "./galat";
import { klaimTanpaAlat, type AturanKlaim } from "./klaim";
import {
  ModelTidakTersedia,
  panggilModel,
  type BalasanModel,
  type DefinisiAlat,
  type PanggilanAlat,
  type Penyedia,
  type PesanModel,
} from "./model";

const BATAS_LANGKAH = 6;
const PERINTAH_MENTAH = /call:default_api|default_api[:.]/i;
const KOREKSI_PERINTAH_MENTAH =
  "[Pemeriksaan otomatis, bukan pesan dari lawan bicara] Balasanmu barusan memuat perintah alat sebagai tulisan, jadi alatnya tidak berjalan dan balasannya tidak dikirim. Panggil alatnya lewat fungsi, lalu balas dengan kalimat biasa. Jangan menyebut pemeriksaan ini.";

export type Alat = {
  nama: string;
  deskripsi: string;
  skema: z.ZodType;
  jalankan: (masukan: unknown) => Promise<unknown>;
};

export function buatAlat<S extends z.ZodType>(alat: {
  nama: string;
  deskripsi: string;
  skema: S;
  jalankan: (masukan: z.output<S>) => Promise<unknown>;
}): Alat {
  return { ...alat, jalankan: async (masukan) => alat.jalankan(alat.skema.parse(masukan)) };
}

export type CatatanAlat = { alat: string; masukan: unknown; hasil: unknown; durasi_ms: number };

type HasilPutaran = { status: "selesai"; balasan: string } | { status: "langkah_habis" | "model_gagal" };

function definisiAlat({ nama, deskripsi, skema }: Alat): DefinisiAlat {
  const parameters: Record<string, unknown> = { ...z.toJSONSchema(skema, { io: "input" }) };
  delete parameters.$schema;
  return { type: "function", function: { name: nama, description: deskripsi, parameters } };
}

function bacaMasukan(teks: string): unknown {
  try {
    return JSON.parse(teks || "{}");
  } catch {
    throw new GalatAlat("masukan_tidak_valid", "Argumen alat bukan JSON yang sah.");
  }
}

function galatUntukModel(galat: unknown): { error: { code: string; message: string } } {
  if (galat instanceof GalatAlat) return { error: { code: galat.code, message: galat.message } };
  if (galat instanceof z.ZodError) {
    return { error: { code: "masukan_tidak_valid", message: z.prettifyError(galat) } };
  }
  throw galat;
}

function berhasil(hasil: unknown): boolean {
  return !(typeof hasil === "object" && hasil !== null && "error" in hasil);
}

function pesanKoreksi(alat: string): string {
  return `[Pemeriksaan otomatis, bukan pesan dari lawan bicara] Balasanmu menyebut sesuatu sudah dilakukan, padahal ${alat} belum dipanggil di giliran ini. Ucapan saja tidak mengubah apa pun. Kalau memang harus dilakukan sekarang, panggil alatnya lalu balas lagi. Kalau yang kamu maksud sudah tercatat sebelumnya atau belum waktunya, tulis ulang balasannya dengan tepat. Jangan menyebut pemeriksaan ini.`;
}

async function jalankanPanggilan(panggilan: PanggilanAlat, daftarAlat: Alat[]): Promise<CatatanAlat> {
  const mulai = performance.now();
  const { name, arguments: teks } = panggilan.function;
  let masukan: unknown = teks;
  let hasil: unknown;
  try {
    masukan = bacaMasukan(teks);
    const alat = daftarAlat.find((a) => a.nama === name);
    if (!alat) throw new GalatAlat("tidak_ditemukan", `Alat ${name} tidak ada.`);
    hasil = await alat.jalankan(masukan);
  } catch (galat) {
    hasil = galatUntukModel(galat);
  }
  return { alat: name, masukan, hasil, durasi_ms: Math.round(performance.now() - mulai) };
}

export async function jalankanPutaran(input: {
  penyedia: Penyedia[];
  sistem: string;
  riwayat: PesanModel[];
  pesan: string;
  alat: Alat[];
  aturanKlaim: AturanKlaim[];
  catat: (catatan: CatatanAlat) => Promise<void>;
}): Promise<HasilPutaran> {
  const definisi = input.alat.map(definisiAlat);
  const pesan: PesanModel[] = [
    { role: "system", content: input.sistem },
    ...input.riwayat,
    { role: "user", content: input.pesan },
  ];
  const alatBerhasil = new Set<string>();
  let sudahDikoreksi = false;
  let penyedia = input.penyedia;

  for (let langkah = 0; langkah < BATAS_LANGKAH; langkah += 1) {
    let balasan: BalasanModel;
    try {
      balasan = await panggilModel(penyedia, pesan, definisi);
    } catch (galat) {
      if (!(galat instanceof ModelTidakTersedia)) throw galat;
      console.error(galat.message);
      return { status: "model_gagal" };
    }
    penyedia = penyedia.slice(penyedia.indexOf(balasan.penyedia));

    if (balasan.panggilan.length === 0) {
      if (!balasan.isi) continue;
      if (PERINTAH_MENTAH.test(balasan.isi)) {
        pesan.push({ role: "user", content: KOREKSI_PERINTAH_MENTAH });
        continue;
      }
      const alatTerlewat = sudahDikoreksi ? null : klaimTanpaAlat(balasan.isi, alatBerhasil, input.aturanKlaim);
      if (!alatTerlewat) return { status: "selesai", balasan: balasan.isi };
      sudahDikoreksi = true;
      pesan.push(
        { role: "assistant", content: balasan.isi },
        { role: "user", content: pesanKoreksi(alatTerlewat) },
      );
      continue;
    }

    pesan.push({ role: "assistant", content: balasan.isi, tool_calls: balasan.panggilan });
    for (const panggilan of balasan.panggilan) {
      const catatan = await jalankanPanggilan(panggilan, input.alat);
      if (berhasil(catatan.hasil)) alatBerhasil.add(catatan.alat);
      await input.catat(catatan);
      pesan.push({ role: "tool", tool_call_id: panggilan.id, content: JSON.stringify(catatan.hasil) });
    }
  }
  return { status: "langkah_habis" };
}
