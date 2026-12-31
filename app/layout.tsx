import type { Metadata, Viewport } from "next";
import { Hanken_Grotesk, Newsreader } from "next/font/google";
import "./globals.css";

const sans = Hanken_Grotesk({ subsets: ["latin"], variable: "--huruf-sans" });
const serif = Newsreader({ subsets: ["latin"], variable: "--huruf-serif", style: ["normal", "italic"] });

export const metadata: Metadata = {
  title: { default: "JagaLapak", template: "%s | JagaLapak" },
  description: "Penjual kue cukup mengobrol, lalu tokonya punya katalog dan asisten yang melayani pesanan.",
};

export const viewport: Viewport = { themeColor: "#f6f3ed" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${sans.variable} ${serif.variable}`}>
      <body className="min-h-dvh font-sans text-base">{children}</body>
    </html>
  );
}
