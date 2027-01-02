import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FormulirAkun } from "@/components/formulir-akun";
import { ambilTokoSaya } from "@/lib/db";
import { GalatApi } from "@/lib/db/galat";
import { googleAktif } from "@/lib/db/masuk";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Buat toko" };

export default async function HalamanDaftar() {
  let tujuan: string | null = null;
  try {
    const toko = await ambilTokoSaya();
    tujuan = toko.status === "aktif" ? "/dashboard" : "/mulai";
  } catch (galat) {
    if (!(galat instanceof GalatApi && galat.code === "belum_login")) throw galat;
  }
  if (tujuan) redirect(tujuan);
  return <FormulirAkun daftar lanjut="/" google={await googleAktif()} />;
}
