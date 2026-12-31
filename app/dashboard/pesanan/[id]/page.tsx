import type { Metadata } from "next";
import { DetailPesanan } from "./detail-pesanan";

export const metadata: Metadata = { title: "Pesanan" };

export default async function HalamanDetail({ params }: PageProps<"/dashboard/pesanan/[id]">) {
  return <DetailPesanan id={(await params).id} />;
}
