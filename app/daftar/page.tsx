import type { Metadata } from "next";
import { FormulirAkun } from "@/components/formulir-akun";
import { googleAktif } from "@/lib/db/masuk";

export const metadata: Metadata = { title: "Buat toko" };

export default async function HalamanDaftar() {
  return <FormulirAkun daftar lanjut="/mulai" google={await googleAktif()} />;
}
