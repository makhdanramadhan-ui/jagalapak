import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ambilTokoSaya } from "@/lib/db";
import { GalatApi } from "@/lib/db/galat";
import { Wawancara } from "./wawancara";

export const metadata: Metadata = { title: "Siapkan toko" };

async function sudahBuka(): Promise<boolean> {
  try {
    return (await ambilTokoSaya()).status === "aktif";
  } catch (galat) {
    if (galat instanceof GalatApi && galat.code === "belum_login") return false;
    throw galat;
  }
}

export default async function HalamanMulai() {
  if (await sudahBuka()) redirect("/dashboard");
  return <Wawancara />;
}
