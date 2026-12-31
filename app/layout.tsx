import type { Metadata, Viewport } from "next";
import { Figtree, Young_Serif } from "next/font/google";
import "./globals.css";

const sans = Figtree({ subsets: ["latin"], variable: "--huruf-sans" });
const serif = Young_Serif({ subsets: ["latin"], weight: "400", variable: "--huruf-serif" });

export const metadata: Metadata = {
  title: { default: "JagaLapak", template: "%s | JagaLapak" },
  description: "Penjual kue cukup mengobrol, lalu tokonya punya katalog dan asisten yang melayani pesanan.",
};

export const viewport: Viewport = { themeColor: "#fffaf4" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${sans.variable} ${serif.variable}`}>
      <body className="min-h-dvh font-sans text-base">{children}</body>
    </html>
  );
}
