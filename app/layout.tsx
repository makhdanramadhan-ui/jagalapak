import type { Metadata, Viewport } from "next";
import { Figtree, Young_Serif } from "next/font/google";
import "./globals.css";

const sans = Figtree({ subsets: ["latin"], variable: "--huruf-sans" });
const serif = Young_Serif({ subsets: ["latin"], weight: "400", variable: "--huruf-serif" });

export const metadata: Metadata = {
  title: { default: "Kuelola", template: "%s | Kuelola" },
  description:
    "Ceritakan usaha kue Anda lewat percakapan. AI Builder menyiapkan website katalog, dashboard admin, dan agen AI toko dari satu data yang sama.",
};

export const viewport: Viewport = { themeColor: "#fffaf4" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" data-scroll-behavior="smooth" className={`${sans.variable} ${serif.variable}`}>
      <body className="min-h-dvh font-sans text-base">{children}</body>
    </html>
  );
}
