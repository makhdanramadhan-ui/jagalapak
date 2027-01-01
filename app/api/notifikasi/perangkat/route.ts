import { z } from "zod";
import { hasilWajib } from "@/lib/db/galat";
import { dbServer } from "@/lib/db/klien";
import { periksa, untukPenjual } from "@/lib/db/respons";

export const GET = untukPenjual(async (toko, request) => {
  const perangkat=periksa(z.uuidv4(),request.headers.get("x-perangkat"));
  const status=hasilWajib<{diizinkan:boolean|null;nyala:boolean;versi:number}>(await dbServer().rpc("atur_push_v3",{
    p_toko:toko.id,p_perangkat:perangkat,p_aksi:"baca",
  }),"Membaca perangkat");
  return {toko:toko.id,...status};
});
