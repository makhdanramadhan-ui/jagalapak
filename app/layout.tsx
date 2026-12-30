import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "JagaLapak",
  description: "Penjual kue cukup mengobrol dengan AI, lalu tokonya punya katalog dan agen yang melayani pesanan.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id">
      <body className="min-h-dvh bg-amber-50 text-stone-900 antialiased">{children}</body>
    </html>
  );
}
