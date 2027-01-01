import { beforeEach,afterEach,expect,it,vi } from "vitest";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { bacaNotifikasi,nyalakanNotifikasi,matikanNotifikasi,keluarPerangkat } from "./notifikasi";

const izin={permission:"granted",requestPermission:vi.fn()};
const putus=vi.fn();
let akun:string, gagal:boolean, perluKlik:boolean;
let sub:ReturnType<typeof langganan>|null;
let nomor=0;
const pref=new Map<string,boolean>();
const aktif=new Set<string>();
const simpan=new Map<string,string>();
function langganan(){
  const endpoint="https://fcm.googleapis.com/tes/"+(++nomor);
  return {endpoint,unsubscribe:async()=>{putus();sub=null;return true},toJSON:()=>({endpoint,keys:{}})};
}
const subscribe=vi.fn(async()=>{
  if(perluKlik) throw new Error();
  return sub=langganan();
});
beforeEach(()=>{
  vi.clearAllMocks();
  akun="a";gagal=false;perluKlik=false;sub=null;
  pref.clear();aktif.clear();simpan.clear();
  izin.permission="granted";
  const sw={pushManager:{getSubscription:async()=>sub,subscribe}};
  vi.stubGlobal("window",{PushManager:{},Notification:izin});
  vi.stubGlobal("Notification",izin);
  vi.stubGlobal("navigator",{serviceWorker:{getRegistration:async()=>sw,register:async()=>sw,ready:Promise.resolve(sw)}});
  vi.stubGlobal("localStorage",{getItem:(k:string)=>simpan.get(k)??null,setItem:(k:string,v:string)=>simpan.set(k,v),removeItem:(k:string)=>simpan.delete(k)});
  vi.stubGlobal("fetch",async (_url:string,init:RequestInit)=>{
    if(gagal) throw new Error();
    const h=new Headers(init.headers);
    const aksi=h.get("x-aksi");
    if(aksi){
      expect(h.get("x-toko")).toBe(akun);
      if(aksi==="nyalakan") pref.set(akun,true);
      if(aksi==="matikan") pref.set(akun,false);
      if(init.method==="POST") aktif.add(akun);else aktif.delete(akun);
    }
    return Response.json({data:{versi:0,toko:akun,diizinkan:pref.get(akun)??null,nyala:aktif.has(akun)}});
  });
});
afterEach(()=>vi.unstubAllGlobals());

it("hanya persetujuan pertama, keluar tetap ingat dan dua tab memulihkan sekali",async()=>{
  expect(await bacaNotifikasi("a")).toBe("mati");
  expect(subscribe).not.toHaveBeenCalled();
  await nyalakanNotifikasi("a");
  await keluarPerangkat(async()=>{});
  expect(aktif.has("a")).toBe(false);
  expect(putus).toHaveBeenCalledOnce();
  expect(await Promise.all([bacaNotifikasi("a"),bacaNotifikasi("a")])).toEqual(["nyala","nyala"]);
  expect(subscribe).toHaveBeenCalledTimes(2);
  expect(izin.requestPermission).not.toHaveBeenCalled();
});

it("akun berbeda dan langganan tanpa pemilik memerlukan konfirmasi baru",async()=>{
  sub=langganan();
  expect(await bacaNotifikasi("a")).toBe("mati");
  expect(sub).toBeNull();
  await nyalakanNotifikasi("a");
  const sebelumnya=sub;
  akun="b";
  await expect(bacaNotifikasi("a")).rejects.toThrow("Akun berubah");
  expect(await bacaNotifikasi("b")).toBe("mati");
  expect(sub).toBeNull();
  await nyalakanNotifikasi("b");
  expect(sub).not.toBe(sebelumnya);
  akun="a";
  expect(await bacaNotifikasi("a")).toBe("mati");
});

it("pilihan mati bertahan saat offline dan sesudah masuk kembali",async()=>{
  await nyalakanNotifikasi("a");
  gagal=true;
  await expect(matikanNotifikasi("a")).rejects.toThrow();
  expect(sub).toBeNull();
  gagal=false;
  await keluarPerangkat(async()=>{});
  expect(await bacaNotifikasi("a")).toBe("dimatikan");
  expect(pref.get("a")).toBe(false);
  await nyalakanNotifikasi("a");
  expect(await bacaNotifikasi("a")).toBe("nyala");
});

it("logout gagal tetap unsubscribe dan menunda pemulihan sampai logout berhasil",async()=>{
  await nyalakanNotifikasi("a");
  gagal=true;
  await expect(keluarPerangkat(async()=>{throw new Error("putus")})).rejects.toThrow("putus");
  expect(sub).toBeNull();
  gagal=false;
  expect(await bacaNotifikasi("a")).toBe("mati");
  await keluarPerangkat(async()=>{});
  expect(await bacaNotifikasi("a")).toBe("nyala");
});

it("izin ditolak atau dicabut tidak pernah memicu permintaan ulang",async()=>{
  await nyalakanNotifikasi("a");
  izin.permission="denied";
  expect(await bacaNotifikasi("a")).toBe("diblokir");
  expect(sub).toBeNull();
  expect(aktif.has("a")).toBe(false);
  expect(await bacaNotifikasi("a")).toBe("diblokir");
  expect(izin.requestPermission).not.toHaveBeenCalled();
});

it("browser meminta klik saat pemulihan",async()=>{
  await nyalakanNotifikasi("a");
  await keluarPerangkat(async()=>{});
  perluKlik=true;
  expect(await bacaNotifikasi("a")).toBe("mati");
  perluKlik=false;
  await nyalakanNotifikasi("a");
  expect(await bacaNotifikasi("a")).toBe("nyala");
});

it("push dan klik lama mengabaikan data pribadi dan URL dari payload",async()=>{
  const events:Record<string,(event:object)=>void>={};
  const showNotification=vi.fn(),openWindow=vi.fn();
  runInNewContext(readFileSync("public/sw.js","utf8"),{URL,self:{
    addEventListener:(name:string,f:(event:object)=>void)=>{events[name]=f},
    registration:{showNotification},clients:{openWindow},location:{origin:"https://tes.invalid"},
  }});
  const rahasia={judul:"rahasia",teks:"rahasia",alamat:"https://asing.invalid"};
  const waitUntil=vi.fn();
  events.push({waitUntil,data:{json:()=>rahasia}});
  events.notificationclick({waitUntil,notification:{close:vi.fn(),data:rahasia}});
  expect(JSON.stringify(showNotification.mock.calls)).not.toContain("rahasia");
  expect(openWindow).toHaveBeenCalledWith("https://tes.invalid/dashboard/notifikasi");
});
