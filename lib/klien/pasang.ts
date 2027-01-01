import { useSyncExternalStore } from "react";

type AjakanPasang = Event & { prompt: () => Promise<{ outcome: "accepted" | "dismissed" }> };

let ajakan: AjakanPasang | null = null;
const pendengar = new Set<() => void>();

function ganti(baru: AjakanPasang | null) {
  ajakan = baru;
  pendengar.forEach((kabari) => kabari());
}

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    ganti(e as AjakanPasang);
  });
  window.addEventListener("appinstalled", () => ganti(null));
}

function dengarkan(kabari: () => void) {
  pendengar.add(kabari);
  return () => void pendengar.delete(kabari);
}

export function usePasangAplikasi(): (() => Promise<void>) | null {
  const tersedia = useSyncExternalStore(dengarkan, () => ajakan, () => null);
  if (!tersedia) return null;
  return async () => {
    await tersedia.prompt();
    ganti(null);
  };
}
