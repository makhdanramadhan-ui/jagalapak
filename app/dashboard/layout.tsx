import type { Metadata } from "next";
import { Merek } from "@/components/ui/merek";
import { Tenda } from "@/components/ui/tenda";
import { Asisten } from "./asisten";
import { KabarToko } from "./kabar-toko";
import { Navigasi } from "./navigasi";
import { PantauInstagram } from "./pantau-instagram";
import { KabarPerangkat } from "./perangkat";

export const metadata: Metadata = { title: "Toko saya" };

export default function TataLetakDashboard({ children }: LayoutProps<"/dashboard">) {
  return (
    <div className="min-h-dvh bg-lembut md:grid md:grid-cols-[15rem_1fr]">
      <div className="bg-putih md:sticky md:top-0 md:h-dvh">
        <Tenda className="hidden md:block" />
        <div className="px-5 py-1 md:pt-6">
          <Merek />
        </div>
        <Navigasi />
      </div>
      <main className="mx-auto w-full max-w-5xl px-5 pt-6 pb-28 md:px-10 md:pt-10 md:pb-16">
        <PantauInstagram />
        <KabarToko />
        <KabarPerangkat />
        {children}
      </main>
      <Asisten />
    </div>
  );
}
