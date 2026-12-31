import { kirim } from "./api";

const ALAMAT = "/api/notifikasi";

export type KeadaanNotifikasi = "tidak_bisa" | "perlu_pasang" | "diblokir" | "mati" | "nyala";

function iPhoneAtauIPad(): boolean {
  return /iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

async function langgananSekarang(): Promise<PushSubscription | null> {
  if (!("serviceWorker" in navigator)) return null;
  const pekerja = await navigator.serviceWorker.getRegistration("/");
  return (await pekerja?.pushManager?.getSubscription()) ?? null;
}

function simpan(langganan: PushSubscription) {
  const { endpoint, keys } = langganan.toJSON();
  return kirim("POST", ALAMAT, { endpoint, p256dh: keys?.p256dh, auth: keys?.auth });
}

export async function bacaNotifikasi(): Promise<KeadaanNotifikasi> {
  if (!("PushManager" in window) || !("Notification" in window)) return iPhoneAtauIPad() ? "perlu_pasang" : "tidak_bisa";
  if (Notification.permission === "denied") return "diblokir";
  const langganan = await langgananSekarang();
  if (!langganan) return "mati";
  await simpan(langganan);
  return "nyala";
}

export async function nyalakanNotifikasi(): Promise<void> {
  if ((await Notification.requestPermission()) !== "granted") return;
  await navigator.serviceWorker.register("/sw.js");
  const { pushManager } = await navigator.serviceWorker.ready;
  await simpan(
    await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY }),
  );
}

export async function matikanNotifikasi(): Promise<void> {
  const langganan = await langgananSekarang();
  if (!langganan) return;
  await kirim("DELETE", ALAMAT, { endpoint: langganan.endpoint });
  await langganan.unsubscribe();
}
