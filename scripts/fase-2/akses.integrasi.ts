import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { it, expect, vi } from "vitest";
import { POST as daftar } from "@/app/api/daftar/route";
import { POST, DELETE, GET } from "@/app/api/notifikasi/route";
import { POST as baca } from "@/app/api/notifikasi/[id]/baca/route";
import { GET as perangkat } from "@/app/api/notifikasi/perangkat/route";
import { PATCH as patchToko } from "@/app/api/toko-saya/route";
import { ambilTokoSaya, klienPenjual } from "@/lib/db";
import { dbServer } from "@/lib/db/klien";
import { alamatBukti } from "@/lib/db/bukti";
import { mulaiChat } from "@/lib/db/sesi-chat";
import { kabariPenjual } from "@/lib/notifikasi";

const {kue,push}=vi.hoisted(()=>({kue:new Map<string,string>(),push:vi.fn()}));
vi.mock("server-only",()=>({}));
vi.mock("web-push",()=>({sendNotification:push,WebPushError:Error}));
vi.mock("next/headers",()=>({cookies:async()=>({
  getAll:()=>Array.from(kue,([name,value])=>({name,value})),
  get:(name:string)=>({value:kue.get(name)}),
  set:(name:string,value:string)=>{if(value) kue.set(name,value);else kue.delete(name)},
})}));
const proyek=process.env.PROYEK_UJI;
const url="http://127.0.0.1:57421";
if(!proyek || !/^kuelola-p1-[a-z0-9]+$/.test(proyek) || process.env.NEXT_PUBLIC_SUPABASE_URL!==url) throw new Error("Hanya Docker terisolasi");
const asli=globalThis.fetch;
vi.stubGlobal("fetch",(input:RequestInfo|URL,init?:RequestInit)=>{
  if(new URL(input instanceof Request?input.url:String(input)).origin!==url) throw new Error("Target eksternal");
  return asli(input,init);
});
const sql=(input:string)=>execFileSync("docker",["exec","-i","supabase_db_"+proyek,"psql","-XqAt","-v","ON_ERROR_STOP=1","-U","postgres","-d","postgres"],
  {input,encoding:"utf8",windowsHide:true,stdio:"pipe"}).trim();
const origin="http://localhost:3000";
const req=(method:string,body?:object,headers:Record<string,string>={},path="")=>new Request(origin+"/api/notifikasi"+path,
  {method,headers:{origin,...headers},body:body?JSON.stringify(body):undefined});
const ctx={params:Promise.resolve({})};
const d1=randomUUID(),d2=randomUUID();
async function buat(){
  kue.clear();
  const email=randomUUID()+"@example.com";
  const res=await daftar(req("POST",{email,sandi:randomUUID()+"A1!"}));
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({data:{email}});
  const toko=await ambilTokoSaya();
  return {id:toko.id,sesi:new Map(kue)};
}
function masuk(akun:Awaited<ReturnType<typeof buat>>){
  kue.clear(); akun.sesi.forEach((v,k)=>kue.set(k,v));
}
async function cek(id:string){
  const res=await perangkat(req("GET",undefined,{"x-perangkat":id}),ctx);
  expect(res.status).toBe(200);
  return (await res.json()).data;
}
function atur(toko:string,id:string,versi:number,aksi:string,no?:number){
  const headers={"x-toko":toko,"x-perangkat":id,"x-versi":String(versi),"x-aksi":aksi};
  const endpoint="https://fcm.googleapis.com/fake/"+no;
  return no?POST(req("POST",{endpoint,p256dh:"A".repeat(87),auth:"B".repeat(22)},headers),ctx):DELETE(req("DELETE",{},headers),ctx);
}
it("Supabase Auth, RLS, dua toko dan dua perangkat, penyimpanan privat, riwayat",async()=>{
  expect((await GET(req("GET"),ctx)).status).toBe(401);
  const a=await buat();
  const b=await buat();
  expect(a.id).not.toBe(b.id);
  const klien=await klienPenjual();
  const tokoLain=await klien.from("toko").select("id").eq("id",a.id);
  expect(tokoLain.data).toEqual([]);
  expect((await klien.rpc("atur_push_v3",{p_toko:a.id,p_perangkat:d1,p_aksi:"baca"})).error).toBeTruthy();
  expect((await klien.from("langganan_notifikasi").select("id")).error).toBeTruthy();
  expect((await atur(a.id,d1,0,"nyalakan",1)).status).toBe(404);
  masuk(a);
  expect((await cek(d1)).diizinkan).toBeNull();
  expect((await atur(a.id,d1,0,"pulihkan",1)).status).toBe(403);
  expect((await atur(a.id,d1,0,"nyalakan",1)).status).toBe(200);
  expect((await atur(a.id,d2,0,"nyalakan",2)).status).toBe(200);
  expect((await atur(a.id,d1,1,"keluar")).status).toBe(200);
  expect(await cek(d1)).toMatchObject({nyala:false,diizinkan:true});
  expect((await cek(d2)).nyala).toBe(true);
  masuk(b);
  expect((await atur(b.id,d1,0,"nyalakan",1)).status).toBe(404);
  expect((await atur(b.id,d1,0,"nyalakan",3)).status).toBe(200);
  masuk(a);
  const hasil=await Promise.all([atur(a.id,d1,2,"pulihkan",4),atur(a.id,d1,2,"pulihkan",4)]);
  expect(hasil.map(r=>r.status).sort()).toEqual([200,409]);
  expect((await atur(a.id,d1,3,"matikan")).status).toBe(200);
  expect((await atur(a.id,d1,4,"pulihkan",4)).status).toBe(403);
  expect((await cek(d1)).diizinkan).toBe(false);
  const id=randomUUID();
  sql(`insert into public.notifikasi(id,toko_id,kategori,kunci_peristiwa,perlu_tindakan)
    values ('${id}','${a.id}','pesanan','tes',true);
    insert into public.notifikasi(toko_id,kategori,kunci_peristiwa)
    select '${a.id}','pesanan','tes'||n from generate_series(1,31) n;`);
  const halaman=async(path="")=>(await (await GET(req("GET",undefined,{},path),ctx)).json()).data;
  const awal=await halaman();
  expect(awal.item).toHaveLength(30);
  const lanjut=await halaman("?cursor="+encodeURIComponent(awal.cursor_berikutnya));
  expect(new Set([...awal.item,...lanjut.item].map(n=>n.id)).size).toBe(32);
  const tandai=()=>baca(req("POST"),{params:Promise.resolve({id})});
  expect((await tandai()).status).toBe(200);
  expect((await halaman("?filter=perlu_tindakan")).item[0]).toMatchObject({id,dibaca_pada:expect.any(String),selesai_pada:null});
  const file=a.id+"/"+id+"/uji.jpg";
  const bucket=dbServer().storage.from("bukti");
  expect((await bucket.upload(file,new Uint8Array([255,216,255,1]),{contentType:"image/jpeg"})).error).toBeNull();
  const alamat=await alamatBukti(a.id,id,file);
  expect(Boolean(alamat)).toBe(true);
  expect((await fetch(alamat!)).status).toBe(200);
  expect(await alamatBukti(b.id,id,file)).toBeNull();
  expect(await alamatBukti(a.id,id,a.id+"/"+id+"/../uji.jpg")).toBeNull();
  const slug="tes-"+a.id;
  sql(`update public.toko set slug='${slug}' where id='${a.id}'`);
  const uji=await mulaiChat(slug,req("POST"));
  expect(uji.kanal).toBe("uji");
  vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY","tiruan");
  vi.stubEnv("VAPID_PRIVATE_KEY","tiruan");
  await kabariPenjual(uji.id,"perlu_dibalas");
  expect(push).not.toHaveBeenCalled();
  masuk(b);
  expect((await halaman()).item).toHaveLength(0);
  expect((await tandai()).status).toBe(404);
  expect((await (await klienPenjual()).storage.from("bukti").download(file)).error).toBeTruthy();
  await expect(mulaiChat(slug,req("POST"))).rejects.toMatchObject({status:404});
  sql(`update public.toko set nama='Toko',minimal_hari_pesan=1 where id='${a.id}';
    insert into public.produk(toko_id,nama,harga,cara_jual,stok) values('${a.id}','Kue',50000,'siap',10);
    update public.toko set status='aktif' where id='${a.id}'`);
  const web=await mulaiChat(slug,req("POST"));
  expect(web.kanal).toBe("web");
  expect(web.id_kanal).not.toBe(uji.id_kanal);
  await kabariPenjual(web.id,"perlu_dibalas");
  expect(push).toHaveBeenCalledTimes(1);
  expect(JSON.parse(push.mock.calls[0][1])).toEqual({judul:"Kuelola",teks:"Ada kabar baru di dashboard.",alamat:"/dashboard/notifikasi"});
  masuk(a);
  const ubahToko=(isi:object)=>patchToko(new Request(origin+"/api/toko-saya",{method:"PATCH",
    headers:{origin,"content-type":"application/json"},body:JSON.stringify(isi)}),ctx);
  expect((await ubahToko({preferensi_push:{pesanan:false}})).status).toBe(200);
  expect(sql(`select preferensi_push->>'pesanan',preferensi_push->>'percakapan' from public.toko where id='${a.id}'`)).toBe("false|true");
  expect((await ubahToko({preferensi_push:{asing:true}})).status).toBe(400);
  await kabariPenjual(web.id,"pesanan_baru");
  expect(push).toHaveBeenCalledTimes(1);
  await kabariPenjual(web.id,"bukti_masuk");
  expect(push).toHaveBeenCalledTimes(2);
  expect((await ubahToko({preferensi_push:{percakapan:false}})).status).toBe(200);
  const {error:galatCatat}=await dbServer().rpc("catat_perlu_dibalas_v3",{p_pelanggan_id:web.id});
  expect(galatCatat).toBeNull();
  await kabariPenjual(web.id,"perlu_dibalas");
  expect(push).toHaveBeenCalledTimes(2);
  const perlu=(await halaman("?filter=perlu_tindakan")).item;
  const kabar=perlu.find((n:{kategori:string;pelanggan_id:string|null})=>n.kategori==="percakapan"&&n.pelanggan_id===web.id);
  expect(kabar).toMatchObject({perlu_tindakan:true,selesai_pada:null});
  expect((await baca(req("POST"),{params:Promise.resolve({id:kabar.id})})).status).toBe(200);
  expect((await halaman("?filter=perlu_tindakan")).item.find((n:{id:string})=>n.id===kabar.id))
    .toMatchObject({dibaca_pada:expect.any(String),selesai_pada:null});
  expect((await dbServer().rpc("tutup_percakapan_v3",{p_toko_id:a.id,p_pelanggan_id:web.id})).error).toBeNull();
  expect((await halaman("?filter=perlu_tindakan")).item.find((n:{id:string})=>n.id===kabar.id)).toBeUndefined();
  expect(sql(`select perlu_dibalas from public.pelanggan where id='${web.id}'`)).toBe("f");
  await (await klienPenjual()).auth.signOut({scope:"local"});
  expect((await GET(req("GET"),ctx)).status).toBe(401);
});
