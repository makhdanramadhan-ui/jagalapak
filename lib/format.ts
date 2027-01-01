const WIB = "Asia/Jakarta";

export function rupiah(nilai: number): string {
  return `Rp${nilai.toLocaleString("id-ID")}`;
}

export function tanggalPanjang(tanggal: string): string {
  return new Date(tanggal).toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function tanggalPendek(tanggal: string): string {
  return new Date(tanggal).toLocaleDateString("id-ID", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export function tulisJam(jam: string): string {
  return `${jam.slice(0, 5).replace(":", ".")} WIB`;
}

export function waktuTerima({ tanggal_ambil, jam_ambil }: { tanggal_ambil: string; jam_ambil: string | null }): string {
  return [tanggalPanjang(tanggal_ambil), ...(jam_ambil ? [tulisJam(jam_ambil)] : [])].join(", ");
}

export function jam(waktu: string): string {
  return new Date(waktu).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: WIB });
}

export function waktuRingkas(waktu: string, sekarang = new Date()): string {
  const hari = (w: Date) => w.toLocaleDateString("en-CA", { timeZone: WIB });
  const saat = new Date(waktu);
  return hari(saat) === hari(sekarang)
    ? jam(waktu)
    : saat.toLocaleDateString("id-ID", { day: "numeric", month: "short", timeZone: WIB });
}
