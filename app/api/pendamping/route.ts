import { ambilTokoSaya, BelumLogin } from "@/lib/db";
import { gagal, tampilkanPendampingan, terimaPesanPenjual } from "./penanganan";

async function untukPenjual(jalankan: (tokoId: string) => Promise<Response>): Promise<Response> {
  try {
    const toko = await ambilTokoSaya();
    return await jalankan(toko.id);
  } catch (galat) {
    if (galat instanceof BelumLogin) return gagal(401, "belum_login", galat.message);
    throw galat;
  }
}

export function GET(): Promise<Response> {
  return untukPenjual(tampilkanPendampingan);
}

export function POST(request: Request): Promise<Response> {
  return untukPenjual((tokoId) => terimaPesanPenjual(tokoId, request));
}
