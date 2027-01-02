import type { Metadata } from "next";
import { FormulirAkun } from "@/components/formulir-akun";
import { googleAktif, tujuanSah } from "@/lib/db/masuk";

export const metadata: Metadata = { title: "Masuk" };

export default async function HalamanMasuk({ searchParams }: PageProps<"/masuk">) {
  const { lanjut, gagal } = await searchParams;
  return (
    <FormulirAkun
      daftar={false}
      lanjut={lanjut ? tujuanSah(lanjut) : "/"}
      google={await googleAktif()}
      galatAwal={gagal === "google" ? "Belum berhasil masuk dengan Google. Coba lagi." : undefined}
    />
  );
}
