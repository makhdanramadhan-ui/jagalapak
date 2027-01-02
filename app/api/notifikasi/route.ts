import { z } from "zod";
import { GalatApi, hasilWajib } from "@/lib/db/galat";
import { dbServer } from "@/lib/db/klien";
import { bacaBody, periksa, untukPenjual } from "@/lib/db/respons";
import { alamatPushSah } from "@/lib/notifikasi";

const endpoint = z.url().max(1000).refine(alamatPushSah);
const skema = z.strictObject({ endpoint, p256dh: z.base64url().length(87), auth: z.base64url().length(22) });

export const POST = untukPenjual(async (toko, request) => {
  const { endpoint, p256dh, auth } = await bacaBody(request, skema);
  const aksi = periksa(z.enum(["nyalakan","pulihkan"]), request.headers.get("x-aksi"));
  return ubah(toko.id,request,aksi,{p_endpoint:endpoint,p_p256dh:p256dh,p_auth:auth});
});

export const DELETE = untukPenjual(async (toko, request) => {
  const aksi = periksa(z.enum(["keluar","matikan","dicabut"]),request.headers.get("x-aksi"));
  const { endpoint: alamat } = await bacaBody(request, z.strictObject({endpoint:endpoint.optional()}));
  return ubah(toko.id,request,aksi,{p_endpoint:alamat});
});

async function ubah(toko:string,request:Request,aksi:string,isi:object) {
  if (request.headers.get("x-toko") !== toko) throw new GalatApi("tidak_ditemukan");
  const perangkat = periksa(z.uuidv4(),request.headers.get("x-perangkat"));
  const versi = periksa(z.string().regex(/^\d{1,9}$/),request.headers.get("x-versi"));
  return {nyala:hasilWajib<{nyala:boolean}>(await dbServer().rpc("atur_push_v3",{
    p_toko:toko,p_perangkat:perangkat,p_versi:Number(versi),p_aksi:aksi,...isi,
  }),"Mengubah langganan").nyala};
}

const filter = z.strictObject({
  filter:z.enum(["semua","belum_dibaca","perlu_tindakan"]).default("semua"),
  cursor:z.string().max(120).optional(),
});
export const GET = untukPenjual(async (toko,request)=>{
  const {searchParams} = new URL(request.url);
  if(new Set(searchParams.keys()).size !== searchParams.size) throw new GalatApi("masukan_tidak_valid");
  const opsi=periksa(filter,Object.fromEntries(searchParams));
  const q = dbServer().from("notifikasi")
    .select("id,kategori,pesanan_id,pelanggan_id,dibaca_pada,perlu_tindakan,selesai_pada,dibuat_pada")
    .eq("toko_id",toko.id).order("dibuat_pada",{ascending:false}).order("id",{ascending:false}).limit(31);
  if(opsi.filter==="belum_dibaca") q.is("dibaca_pada",null);
  if(opsi.filter==="perlu_tindakan") q.eq("perlu_tindakan",true).is("selesai_pada",null);
  if(opsi.cursor){
    const [waktu,id]=periksa(z.tuple([z.iso.datetime({offset:true}),z.uuid()]),opsi.cursor.split("|"));
    q.or(`dibuat_pada.lt.${waktu},and(dibuat_pada.eq.${waktu},id.lt.${id})`);
  }
  const [barisRes, perluRes, belumRes] = await Promise.all([
    q,
    dbServer()
      .from("notifikasi")
      .select("id", { count: "exact", head: true })
      .eq("toko_id", toko.id)
      .eq("perlu_tindakan", true)
      .is("selesai_pada", null),
    dbServer()
      .from("notifikasi")
      .select("id", { count: "exact", head: true })
      .eq("toko_id", toko.id)
      .is("dibaca_pada", null),
  ]);
  const baris = hasilWajib(barisRes, "Membaca notifikasi");
  const akhir = baris[29];
  return {
    item: baris.slice(0, 30),
    cursor_berikutnya: baris.length > 30 ? `${akhir.dibuat_pada}|${akhir.id}` : null,
    ringkasan: {
      perlu_tindakan: perluRes.count ?? 0,
      belum_dibaca: belumRes.count ?? 0,
    },
  };
});
