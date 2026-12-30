const PILIHAN: [pola: RegExp, pilihan: string[]][] = [
  [
    /berapa hari|hari sebelum|sehari sebelum|dadakan/,
    ["Hari itu juga", "1 hari sebelumnya", "2 hari sebelumnya", "3 hari sebelumnya"],
  ],
  [/sudah jadi.*(dibuat|dipesan)|(dibuat|dipesan).*sudah jadi/, ["Sudah jadi", "Dibuat setelah dipesan"]],
  [/kue (lain|lagi)/, ["Tambah kue lain", "Sudah semua"]],
  [/\b(dp|uang muka)\b/, ["Bayar DP dulu", "Bayar lunas dulu", "Bayar saat diambil", "Lewati dulu"]],
];

export function pilihanBawaan(balasan: string): string[] {
  const pertanyaan = (balasan.toLowerCase().match(/[^.!?\n]+\?/g) ?? []).at(-1) ?? "";
  return PILIHAN.find(([pola]) => pola.test(pertanyaan))?.[1] ?? [];
}
