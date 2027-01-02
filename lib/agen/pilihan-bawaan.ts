const POLA_JADWAL = /berapa hari|hari sebelum|sehari sebelum|dadakan|\bh-\d/;
const PILIHAN_JADWAL = ["Hari itu juga", "1 hari sebelumnya", "2 hari sebelumnya", "3 hari sebelumnya"];

const PILIHAN: [pola: RegExp, pilihan: string[]][] = [
  [POLA_JADWAL, PILIHAN_JADWAL],
  [/buka.*hari apa|hari apa.*buka/, ["Setiap hari", "Senin-Sabtu", "Senin-Jumat"]],
  [/sudah jadi.*(dibuat|dipesan)|(dibuat|dipesan).*sudah jadi/, ["Sudah jadi", "Dibuat setelah dipesan"]],
  [/warna/, ["Cokelat", "Merah", "Ungu", "Pink"]],
  [/kue (lain|lagi)/, ["Tambah kue lain", "Sudah semua"]],
  [/(cara|metode) (bayar|pembayaran) (lain|lagi)/, ["Tambah cara bayar", "Sudah semua"]],
  [/(cara|metode) (bayar|pembayaran) apa/, ["GoPay", "DANA", "OVO", "Sudah semua"]],
  [/qris.*transfer|transfer.*qris|bayar.*lewat apa/, ["QRIS", "Transfer bank", "GoPay, DANA, atau OVO", "Semuanya"]],
  [/bentuk.*loyang|loyang.*bentuk|bulat.*kotak|kotak.*bulat/, ["Bulat", "Kotak", "Persegi panjang"]],
  [/untuk satu apa|satuan/, ["Loyang", "Kotak", "Toples", "Buah"]],
  [/ongkir|ongkos/, ["Gratis", "Tarif tetap", "Sesuai jarak/radius"]],
  [/bayar/, ["Bayar di muka", "Bayar saat diambil", "Lewati dulu"]],
  [/diantar|dikirim|diambil sendiri/, ["Diambil sendiri", "Bisa diantar", "Lewati dulu"]],
];

const PERTANYAAN_BEBAS =
  /\b(nama (usaha|toko|kue|produk)|harganya|berapa harga|stoknya berapa|nomor rekening|nomor (gopay|dana|ovo)|atas nama|alamat|jam berapa|berapa pesanan|sanggup.*berapa|berapa (pcs|potong|buah|cm|gram|gr)|isinya berapa|diameternya|ukurannya|panjang.*lebar)\b/i;

export function pertanyaanTeksBebas(balasan: string): boolean {
  const pertanyaan = (balasan.toLowerCase().match(/[^.!?\n]+\?/g) ?? []).at(-1);
  return Boolean(pertanyaan && PERTANYAAN_BEBAS.test(pertanyaan));
}

export function pilihanBawaan(balasan: string): string[] {
  const teks = balasan.toLowerCase();
  const pertanyaan = (teks.match(/[^.!?\n]+\?/g) ?? []).at(-1);
  if (!pertanyaan) return [];
  const cocok = PILIHAN.find(([pola]) => pola.test(pertanyaan));
  if (cocok) return cocok[1];
  return /kapan|berapa lama/.test(pertanyaan) && POLA_JADWAL.test(teks) ? PILIHAN_JADWAL : [];
}
