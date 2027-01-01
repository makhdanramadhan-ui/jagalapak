"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Toko } from "@/lib/tipe";
import { BarPercobaan } from "./bar-percobaan";
import { ObrolanPembeli, type IsiObrolan } from "./obrolan-pembeli";

type Props = IsiObrolan & {
  warna: Toko["warna"];
  milikSendiri: boolean;
  setelahMencoba: string;
};

export function ChatPembeli({ warna, milikSendiri, setelahMencoba, ...obrolan }: Props) {
  const router = useRouter();
  return (
    <div data-warna={warna} className="flex h-dvh flex-col bg-toko-muda">
      <header className="bg-toko text-white">
        <div className="mx-auto flex max-w-2xl items-center gap-1 py-2 pr-4 pl-2">
          <Link href={`/toko/${obrolan.slug}`} aria-label="Kembali ke katalog" className="grid size-12 place-items-center">
            <ArrowLeft aria-hidden />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate font-serif text-2xl leading-tight">{obrolan.nama}</h1>
            <p className="text-sm">Dibalas asisten AI</p>
          </div>
        </div>
      </header>
      {milikSendiri && <BarPercobaan slug={obrolan.slug} onSelesai={() => router.push(setelahMencoba)} />}
      <ObrolanPembeli {...obrolan} />
    </div>
  );
}
