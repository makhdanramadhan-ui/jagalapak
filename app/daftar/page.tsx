import type { Metadata } from "next";
import { FormulirAkun } from "@/components/formulir-akun";

export const metadata: Metadata = { title: "Buat toko" };

export default function HalamanDaftar() {
  return <FormulirAkun daftar lanjut="/mulai" />;
}
