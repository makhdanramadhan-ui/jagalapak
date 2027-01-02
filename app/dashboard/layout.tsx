import type { Metadata } from "next";
import { KabarMasuk } from "@/components/ui/kabar-masuk";
import { Merek } from "@/components/ui/merek";
import { Tenda } from "@/components/ui/tenda";
import { Asisten } from "./asisten";
import { KabarToko } from "./kabar-toko";
import { Keluar } from "./keluar";
import { Navigasi } from "./navigasi";
import { KabarPerangkat } from "./perangkat";
import { RingkasanNotifikasi } from "./ringkasan-notifikasi";
import { IdentitasToko, WadahDashboard } from "./wadah-dashboard";

export const metadata: Metadata = { title: "Toko saya" };

export default function TataLetakDashboard({ children }: LayoutProps<"/dashboard">) {
  return (
    <WadahDashboard>
      <div className="bg-putih pb-4 md:sticky md:top-0 md:flex md:h-dvh md:flex-col md:overflow-y-auto md:pb-0">
        <Tenda className="hidden md:block" />
        <div className="px-5 py-1 md:pt-6">
          <Merek />
        </div>
        <IdentitasToko />
        <Navigasi />
        <div className="mt-auto hidden px-3 pt-6 pb-4 md:block">
          <div className="border-t border-garis pt-3">
            <Keluar />
          </div>
        </div>
      </div>
      <main className="mx-auto w-full max-w-5xl px-5 pt-6 pb-28 md:px-10 md:pt-10 md:pb-16">
        <KabarMasuk className="mb-6" />
        <RingkasanNotifikasi />
        <KabarToko />
        <KabarPerangkat />
        {children}
      </main>
      <Asisten />
    </WadahDashboard>
  );
}
