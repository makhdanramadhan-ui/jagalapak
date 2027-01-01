"use client";

import { Check, Copy, Share2 } from "lucide-react";
import { useState } from "react";
import { TautanTombol, Tombol } from "@/components/ui/tombol";

export function BagikanToko({ slug, nama }: { slug: string; nama: string }) {
  const [tersalin, setTersalin] = useState(false);
  const [teleTersalin, setTeleTersalin] = useState(false);
  const alamat = () => `${location.origin}/toko/${slug}`;
  const bot = (process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || "Kuelolabot").replace(/^@/, "");
  const alamatTele = `https://t.me/${bot}?start=${slug}`;

  async function salin() {
    await navigator.clipboard.writeText(alamat());
    setTersalin(true);
  }

  async function salinTele() {
    await navigator.clipboard.writeText(alamatTele);
    setTeleTersalin(true);
    setTimeout(() => setTeleTersalin(false), 2500);
  }

  async function bagikan() {
    if (!navigator.share) return salin();
    await navigator.share({ title: nama, url: alamat() }).catch((galat: unknown) => {
      if (!(galat instanceof DOMException && galat.name === "AbortError")) throw galat;
    });
  }

  return (
    <div className="flex flex-wrap gap-3">
      <Tombol onClick={() => void bagikan()}>
        <Share2 aria-hidden className="size-5" />
        Bagikan
      </Tombol>
      <Tombol ragam="garis" onClick={() => void salin()}>
        {tersalin ? <Check aria-hidden className="size-5" /> : <Copy aria-hidden className="size-5" />}
        {tersalin ? "Tersalin" : "Salin alamat"}
      </Tombol>
      <Tombol ragam="garis" onClick={() => void salinTele()}>
        {teleTersalin ? <Check aria-hidden className="size-5" /> : <Copy aria-hidden className="size-5" />}
        {teleTersalin ? "Link Telegram tersalin" : "Salin link Telegram"}
      </Tombol>
      <TautanTombol ragam="garis" href={`/toko/${slug}`}>
        Lihat toko
      </TautanTombol>
    </div>
  );
}
