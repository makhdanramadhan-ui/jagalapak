import type { Kemajuan, KunciLangkah, Pengetahuan, Produk, Toko } from "@/lib/tipe";

export const LANGKAH_BOLEH_DILEWATI = ["foto", "bayar", "aturan", "coba"] as const satisfies KunciLangkah[];

type DataPersiapan = {
  toko: Toko;
  produk: Produk[];
  pengetahuan: Pengetahuan[];
  adaPesananUji: boolean;
};

export function susunKemajuan({ toko, produk, pengetahuan, adaPesananUji }: DataPersiapan): Kemajuan {
  const selesai: Record<KunciLangkah, boolean> = {
    nama: toko.nama !== null,
    produk: produk.length > 0,
    foto: produk.length > 0 && produk.every((p) => p.foto_url !== null),
    jadwal: toko.minimal_hari_pesan !== null,
    bayar: toko.cara_bayar !== null,
    aturan: pengetahuan.length > 0,
    coba: adaPesananUji,
  };
  const urutan: KunciLangkah[] = ["nama", "produk", "foto", "jadwal", "bayar", "aturan", "coba"];
  const bolehDilewati = new Set<KunciLangkah>(LANGKAH_BOLEH_DILEWATI);
  const langkah = urutan.map((kunci) => ({
    kunci,
    selesai: selesai[kunci],
    dilewati: !selesai[kunci] && bolehDilewati.has(kunci) && toko.langkah_dilewati.includes(kunci),
  }));

  return {
    langkah,
    berikutnya: langkah.find((l) => !l.selesai && !l.dilewati)?.kunci ?? null,
    siap_dibuka: urutan.every((kunci) => selesai[kunci] || bolehDilewati.has(kunci)),
  };
}
