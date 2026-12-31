import type { Metadata } from "next";
import { PeriksaToko } from "./periksa-toko";

export const metadata: Metadata = { title: "Periksa toko" };

export default function HalamanPeriksa() {
  return <PeriksaToko />;
}
