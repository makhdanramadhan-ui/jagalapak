import { GalatApi, hasilWajib } from "@/lib/db/galat";
import { dbServer } from "@/lib/db/klien";
import { idSah, untukPenjual } from "@/lib/db/respons";

export const POST = untukPenjual<{id:string}>(async (toko,request,{id})=>{
  if(await request.text()) throw new GalatApi("masukan_tidak_valid");
  const milik={id:idSah(id),toko_id:toko.id};
  const db=dbServer();
  const hasil=await db.from("notifikasi").update({dibaca_pada:new Date().toISOString()})
    .match(milik).is("dibaca_pada",null).select("id,dibaca_pada").maybeSingle();
  if(hasil.error || hasil.data) return hasilWajib(hasil,"Menandai notifikasi");
  return hasilWajib(await db.from("notifikasi").select("id,dibaca_pada").match(milik).maybeSingle(),"Membaca notifikasi");
});
