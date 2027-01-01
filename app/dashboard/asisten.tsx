"use client";

import { ChefHat, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import useSWR from "swr";
import { Gelembung, SedangMengetik } from "@/components/chat/gelembung";
import { KolomTulis } from "@/components/chat/kolom-tulis";
import { GelembungPendamping } from "@/components/chat/pesan-pendamping";
import { useGulirBawah } from "@/components/chat/use-gulir-bawah";
import { Gagal, Memuat, PesanGalat } from "@/components/ui/keadaan";
import { Tombol } from "@/components/ui/tombol";
import { api } from "@/lib/klien/api";
import { useObrolan } from "@/lib/klien/use-obrolan";
import type { Toko } from "@/lib/tipe";

function Obrolan({ onTutup }: { onTutup: () => void }) {
  const { data, error, mutate, terkirim, sibuk, galat, kirimPesan } = useObrolan();
  const daftar = useGulirBawah<HTMLDivElement>(`${data?.pesan.length}-${sibuk}`);
  const pilihan = sibuk ? [] : (data?.pesan.at(-1)?.pilihan ?? []);

  useEffect(() => {
    const tekan = (e: KeyboardEvent) => e.key === "Escape" && onTutup();
    window.addEventListener("keydown", tekan);
    return () => window.removeEventListener("keydown", tekan);
  }, [onTutup]);

  return (
    <section
      role="dialog"
      aria-label="Asisten AI"
      className="muncul fixed inset-0 z-20 flex flex-col overflow-hidden bg-lembut md:inset-auto md:right-6 md:bottom-6 md:h-[min(40rem,calc(100dvh-3rem))] md:w-[25rem] md:rounded-3xl md:shadow-[0_24px_60px_-20px_rgb(59_23_32/0.55)]"
    >
      <header className="flex items-center justify-between bg-beri py-1 pr-1 pl-5 text-white">
        <h2 className="flex items-center gap-3 font-serif text-2xl">
          <ChefHat aria-hidden />
          Asisten AI
        </h2>
        <button type="button" aria-label="Tutup asisten" onClick={onTutup} className="grid size-12 place-items-center rounded-full">
          <X aria-hidden />
        </button>
      </header>
      <div ref={daftar} aria-live="polite" className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {error && !data && <Gagal galat={error} onUlang={() => void mutate()} />}
        {!error && !data && <Memuat />}
        {data?.pesan.map((p) => (
          <GelembungPendamping key={p.id} pesan={p} />
        ))}
        {terkirim && <Gelembung milikSaya>{terkirim}</Gelembung>}
        {sibuk && <SedangMengetik />}
      </div>
      <div className="space-y-3 bg-putih p-3">
        <PesanGalat>{galat}</PesanGalat>
        {pilihan.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {pilihan.map((p) => (
              <Tombol key={p} ragam="garis" onClick={() => kirimPesan(p)}>
                {p}
              </Tombol>
            ))}
          </div>
        )}
        {data && <KolomTulis sibuk={sibuk} onKirim={kirimPesan} />}
      </div>
    </section>
  );
}

export function Asisten() {
  const { data: toko } = useSWR("/api/toko-saya", api<Toko>);
  const [terbuka, setTerbuka] = useState(false);
  const jalur = usePathname();
  if (toko?.status !== "aktif") return null;
  if (terbuka) return <Obrolan onTutup={() => setTerbuka(false)} />;
  if (jalur === "/dashboard/chat") return null;
  return (
    <Tombol
      onClick={() => setTerbuka(true)}
      className="fixed right-4 bottom-20 z-10 shadow-[0_12px_28px_-10px_rgb(59_23_32/0.6)] md:right-6 md:bottom-6"
    >
      <ChefHat aria-hidden className="size-5" />
      Tanya AI
    </Tombol>
  );
}
