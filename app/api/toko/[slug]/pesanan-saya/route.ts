import { daftarPesananPembeli, wajibAkunPembeli } from "@/lib/db/pembeli";
import { tokoUntukPengunjung } from "@/lib/db/publik";
import { jawab } from "@/lib/db/respons";

export function GET(_: Request, { params }: RouteContext<"/api/toko/[slug]/pesanan-saya">) {
  return jawab(async () => {
    const [{ toko }, akun] = await Promise.all([tokoUntukPengunjung((await params).slug), wajibAkunPembeli()]);
    const hasil = await daftarPesananPembeli(toko, akun.user_id);
    return { akun, ...hasil };
  });
}
