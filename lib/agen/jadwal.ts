import { hariTutup, NAMA_HARI } from "./hari-buka";
import { rentangJam } from "./jam";

export function jadwalDariTeks(teks: string) {
  const libur = hariTutup(teks);
  const jam = rentangJam(teks);
  return {
    hari_buka: NAMA_HARI.flatMap((hari, i) => libur.includes(hari) ? [] : [i]),
    buka_pukul: jam?.buka ?? null,
    tutup_pukul: jam?.tutup ?? null,
  };
}
