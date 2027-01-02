"use client";

import { Check, Copy, Printer } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { TautanTombol, Tombol } from "@/components/ui/tombol";

type StatusSalin = "diam" | "tersalin" | "gagal";

export function AksiNota({
  slug,
  namaToko,
  ringkasan,
  pdfUrl,
}: {
  slug: string | null;
  namaToko: string;
  ringkasan: string;
  pdfUrl?: string;
}) {
  const [status, setStatus] = useState<StatusSalin>("diam");
  const [pengumuman, setPengumuman] = useState("");
  const terakhir = useRef("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  async function salinRingkasan() {
    if (timer.current) clearTimeout(timer.current);
    let ok = false;
    try {
      await navigator.clipboard.writeText(ringkasan);
      ok = true;
    } catch {
      ok = false;
    }
    let pesan = ok ? "Ringkasan nota tersalin" : "Gagal menyalin nota";
    if (pesan === terakhir.current) pesan += "\u00A0";
    terakhir.current = pesan;
    setStatus(ok ? "tersalin" : "gagal");
    setPengumuman(pesan);
    timer.current = setTimeout(() => {
      setStatus("diam");
      setPengumuman("");
    }, 2500);
  }

  return (
    <div className="tanpa-cetak mx-auto mt-8 flex max-w-md flex-col items-center gap-3">
      <div className="flex flex-wrap justify-center gap-3">
        <Tombol ragam="garis" onClick={() => window.print()}>
          <Printer aria-hidden className="size-5" />
          Simpan / Cetak
        </Tombol>
        {pdfUrl && (
          <TautanTombol ragam="garis" href={pdfUrl}>
            Unduh PDF
          </TautanTombol>
        )}
        <Tombol ragam="garis" onClick={() => void salinRingkasan()}>
          {status === "tersalin" ? <Check aria-hidden className="size-5" /> : <Copy aria-hidden className="size-5" />}
          {status === "tersalin" ? "Tersalin" : "Salin ringkasan"}
        </Tombol>
        {slug && (
          <TautanTombol ragam="toko" href={`/toko/${slug}/chat`}>
            Chat {namaToko}
          </TautanTombol>
        )}
      </div>
      <p
        role="status"
        className={`min-h-6 text-sm font-medium transition-opacity duration-150 ${
          pengumuman ? "opacity-100" : "opacity-0"
        } ${status === "gagal" ? "text-bahaya" : "text-pandan"}`}
      >
        {pengumuman}
      </p>
    </div>
  );
}
