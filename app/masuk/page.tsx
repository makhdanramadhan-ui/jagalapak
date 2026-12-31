import type { Metadata } from "next";
import { FormulirAkun } from "@/components/formulir-akun";

export const metadata: Metadata = { title: "Masuk" };

const TUJUAN_SAH = /^\/(mulai|dashboard)(\/[\w-]+)*$/;

export default async function HalamanMasuk({ searchParams }: PageProps<"/masuk">) {
  const { lanjut } = await searchParams;
  const tujuan = typeof lanjut === "string" && TUJUAN_SAH.test(lanjut) ? lanjut : "/dashboard";
  return <FormulirAkun daftar={false} lanjut={tujuan} />;
}
