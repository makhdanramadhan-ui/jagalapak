export function slugDariNama(nama: string): string {
  const slug = nama
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return slug || "toko";
}

export function rapikanNama(nama: string): string {
  return nama === nama.toLowerCase() ? nama.replace(/(^|\s)\p{L}/gu, (huruf) => huruf.toUpperCase()) : nama;
}
