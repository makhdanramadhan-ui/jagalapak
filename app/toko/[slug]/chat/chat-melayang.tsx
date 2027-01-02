"use client";

import { MessageCircle, X } from "lucide-react";
import { useEffect, useState } from "react";
import { TautanTombol, Tombol } from "@/components/ui/tombol";
import { ObrolanPembeli, type IsiObrolan } from "./obrolan-pembeli";

function JendelaChat({ onTutup, ...obrolan }: IsiObrolan & { onTutup: () => void }) {
  useEffect(() => {
    const tekan = (e: KeyboardEvent) => e.key === "Escape" && onTutup();
    window.addEventListener("keydown", tekan);
    return () => window.removeEventListener("keydown", tekan);
  }, [onTutup]);

  return (
    <section
      role="dialog"
      aria-label={`Chat dengan ${obrolan.nama}`}
      className="muncul fixed inset-0 z-20 flex flex-col overflow-hidden bg-toko-muda md:inset-auto md:right-6 md:bottom-6 md:h-[min(40rem,calc(100dvh-3rem))] md:w-[25rem] md:rounded-3xl md:shadow-[0_24px_60px_-20px_rgb(59_23_32/0.55)]"
    >
      <header className="flex items-center justify-between bg-toko py-2 pr-1 pl-5 text-white">
        <div className="min-w-0">
          <h2 className="truncate font-serif text-2xl leading-tight">{obrolan.nama}</h2>
          <p className="text-sm">Dibalas asisten AI</p>
        </div>
        <button type="button" aria-label="Tutup chat" onClick={onTutup} className="grid size-12 shrink-0 place-items-center rounded-full">
          <X aria-hidden />
        </button>
      </header>
      <ObrolanPembeli {...obrolan} />
    </section>
  );
}

export function ChatMelayang({ wajibMasuk = false, ...props }: IsiObrolan & { wajibMasuk?: boolean }) {
  const [terbuka, setTerbuka] = useState(false);
  if (wajibMasuk) {
    return (
      <TautanTombol
        ragam="toko"
        href={`/toko/${props.slug}/masuk?lanjut=${encodeURIComponent(`/toko/${props.slug}/chat`)}`}
        className="fixed inset-x-5 bottom-5 z-10 min-h-14 shadow-[0_10px_24px_-8px_rgb(59_23_32/0.5)] md:right-6 md:bottom-6 md:left-auto md:px-8"
      >
        <MessageCircle aria-hidden className="size-5" />
        Tanya AI / pesan lewat chat
      </TautanTombol>
    );
  }
  if (terbuka) return <JendelaChat {...props} onTutup={() => setTerbuka(false)} />;
  return (
    <Tombol
      ragam="toko"
      onClick={() => setTerbuka(true)}
      className="fixed inset-x-5 bottom-5 z-10 min-h-14 shadow-[0_10px_24px_-8px_rgb(59_23_32/0.5)] md:right-6 md:bottom-6 md:left-auto md:px-8"
    >
      <MessageCircle aria-hidden className="size-5" />
      Tanya AI / pesan lewat chat
    </Tombol>
  );
}
