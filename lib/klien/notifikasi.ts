import { api } from "./api";

const ALAMAT = "/api/notifikasi";
const PERANGKAT = "kuelola.perangkat";
const PEMILIK = "kuelola.pemilik-push";
const KELUAR = "kuelola.proses-keluar";
const SIDIK = "kuelola.sidik-push";
const mati = (toko:string) => "kuelola.mati." + toko;

export type KeadaanNotifikasi = "tidak_bisa" | "perlu_pasang" | "diblokir" | "mati" | "dimatikan" | "nyala";
type Status = { toko:string; versi:number; diizinkan:boolean|null; nyala:boolean };
type Aksi = "nyalakan" | "pulihkan" | "matikan" | "keluar" | "dicabut";

let antrean = Promise.resolve();
async function serial<T>(kerja:()=>Promise<T>):Promise<T> {
  if (navigator.locks) return await navigator.locks.request("kuelola-push",kerja);
  const hasil = antrean.then(kerja);
  antrean = hasil.then(()=>{},()=>{});
  return hasil;
}

async function status(toko?:string) {
  const id = localStorage.getItem(PERANGKAT) || crypto.randomUUID();
  localStorage.setItem(PERANGKAT,id);
  const headers = {"x-perangkat":id};
  const data = await api<Status>(ALAMAT+"/perangkat",{headers,cache:"no-store",signal:AbortSignal.timeout(5000)});
  if (toko && data.toko!==toko) throw new Error("Akun berubah. Muat ulang halaman ini.");
  const ubah = (aksi:Aksi,isi:object={}) => api(ALAMAT,{
    method:aksi==="nyalakan" || aksi==="pulihkan" ? "POST":"DELETE",
    headers:{...headers,"Content-Type":"application/json","x-toko":data.toko,"x-aksi":aksi,"x-versi":String(data.versi)},
    body:JSON.stringify(isi),signal:AbortSignal.timeout(5000),
  });
  return {...data,ubah};
}

async function putus() {
  const sw = await navigator.serviceWorker?.getRegistration("/");
  if (!sw) return;
  const langganan = await sw.pushManager?.getSubscription();
  try {
    if (langganan && !await langganan.unsubscribe() && await sw.pushManager.getSubscription()) throw new Error();
  } catch {
    if(!await sw.unregister()) throw new Error("Periksa izin notifikasi di browser.");
  } finally {
    for (const n of await sw.getNotifications?.() ?? []) n.close();
  }
}

async function sidik(endpoint:string) {
  const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(endpoint));
  return Array.from(new Uint8Array(bytes)).join("-");
}

async function sinkron(toko:string, manual:boolean):Promise<KeadaanNotifikasi> {
  if (!("PushManager" in window) || !("Notification" in window) || !navigator.serviceWorker) {
    return /iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints>1) ? "perlu_pasang":"tidak_bisa";
  }
  if (localStorage.getItem(KELUAR)) return "mati";
  const data = await status(toko);
  const sama = localStorage.getItem(PEMILIK)===toko;
  if(!sama) {
    await putus();
    localStorage.removeItem(PEMILIK);
    localStorage.removeItem(SIDIK);
  }
  if (!manual && localStorage.getItem(mati(toko))) {
    await putus();
    if(data.diizinkan!==false || data.nyala) await data.ubah("matikan");
    return "dimatikan";
  }
  if (Notification.permission!=="granted") {
    await putus();
    if(data.nyala) await data.ubah("dicabut");
    return Notification.permission==="denied"?"diblokir":"mati";
  }
  if (!manual && (!sama || !data.diizinkan)) {
    await putus();
    if(data.nyala) await data.ubah("dicabut");
    return data.diizinkan===false?"dimatikan":"mati";
  }
  await navigator.serviceWorker.register("/sw.js");
  const {pushManager} = await navigator.serviceWorker.ready;
  let sub = await pushManager.getSubscription();
  if(sub && localStorage.getItem(SIDIK)!==await sidik(sub.endpoint)){
    await putus();
    if(!manual) {
      localStorage.removeItem(PEMILIK);
      if(data.nyala) await data.ubah("dicabut");
      return "mati";
    }
    sub=null;
  }
  if(!manual && sub && data.nyala) return "nyala";
  try {
    sub ??= await pushManager.subscribe({userVisibleOnly:true, applicationServerKey:process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY});
  } catch {
    if(!manual) return "mati";
    throw new Error("Aktifkan izin notifikasi browser, lalu coba lagi.");
  }
  const {endpoint,keys}=sub.toJSON();
  try {
    await data.ubah(manual?"nyalakan":"pulihkan",{endpoint,p256dh:keys?.p256dh,auth:keys?.auth});
    localStorage.setItem(SIDIK,await sidik(sub.endpoint));
    localStorage.setItem(PEMILIK,toko);
    localStorage.removeItem(mati(toko));
  } catch(error) {
    await putus();
    throw error;
  }
  return "nyala";
}

export function bacaNotifikasi(toko:string) {
  return serial(()=>sinkron(toko,false));
}

export async function nyalakanNotifikasi(toko:string) {
  if(Notification.permission==="default" && await Notification.requestPermission()!=="granted") return;
  await serial(()=>sinkron(toko,true));
}

export function matikanNotifikasi(toko:string) {
  return serial(async()=>{
    localStorage.setItem(mati(toko),"1");
    try {
      await (await status(toko)).ubah("matikan");
    } finally {
      if(localStorage.getItem(PEMILIK)===toko) await putus();
    }
  });
}

export function keluarPerangkat(akhiri:()=>Promise<void>) {
  return serial(async()=>{
    // Kegagalan push tidak boleh menghalangi pengguna keluar dari Supabase.
    try {
      localStorage.setItem(KELUAR,"1");
      if(localStorage.getItem(PERANGKAT)) await (await status()).ubah("keluar");
    } catch { /* cabut di browser juga saat server tidak terjangkau */ }
    await putus().catch(()=>console.warn("Periksa izin notifikasi perangkat."));
    await akhiri();
    try { localStorage.removeItem(KELUAR); } catch { /* penyimpanan dinonaktifkan */ }
  });
}
