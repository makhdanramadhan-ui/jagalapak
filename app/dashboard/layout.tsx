import type { Metadata } from "next";
import { Merek } from "@/components/ui/merek";
import { KabarToko } from "./kabar-toko";
import { Navigasi } from "./navigasi";

export const metadata: Metadata = { title: "Toko saya" };

export default function TataLetakDashboard({ children }: LayoutProps<"/dashboard">) {
  return (
    <div className="mx-auto max-w-6xl md:grid md:min-h-dvh md:grid-cols-[13rem_1fr]">
      <div className="px-5 pt-4 md:border-r md:border-garis">
        <Merek />
        <Navigasi />
      </div>
      <main className="px-5 pt-6 pb-28 md:px-10 md:pt-10 md:pb-16">
        <KabarToko />
        {children}
      </main>
    </div>
  );
}
