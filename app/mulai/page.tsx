import type { Metadata } from "next";
import { Wawancara } from "./wawancara";

export const metadata: Metadata = { title: "Siapkan toko" };

export default function HalamanMulai() {
  return <Wawancara />;
}
