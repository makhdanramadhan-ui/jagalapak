import { buatProduk, daftarProduk, skemaProdukBaru } from "@/lib/db/produk";
import { bacaBody, untukPenjual } from "@/lib/db/respons";

export const GET = untukPenjual((toko) => daftarProduk(toko.id));
export const POST = untukPenjual(async (toko, request) => buatProduk(toko.id, await bacaBody(request, skemaProdukBaru)));
