import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { GalatApi } from "@/lib/db/galat";
import { akunPembeliSaya } from "@/lib/db/pembeli";
import { tokoUntukPengunjung } from "@/lib/db/publik";
import { gayaWarna } from "@/lib/warna";
import { DaftarPesananPembeli } from "./daftar-pesanan-pembeli";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Pesanan Saya" };

export default async function HalamanPesananSaya({ params }: PageProps<"/toko/[slug]/pesanan-saya">) {
  const { slug } = await params;
  const { toko } = await tokoUntukPengunjung(slug).catch((galat: unknown) => {
    if (galat instanceof GalatApi && galat.code === "tidak_ditemukan") notFound();
    throw galat;
  });
  const { akun } = await akunPembeliSaya();
  if (!akun) {
    redirect(`/toko/${slug}/masuk?lanjut=${encodeURIComponent(`/toko/${slug}/pesanan-saya`)}`);
  }

  return (
    <div data-warna={toko.warna} style={gayaWarna(toko.warna)} className="min-h-dvh bg-toko-muda pb-20">
      <header className="bg-toko text-white">
        <div className="mx-auto flex max-w-2xl items-center gap-1 py-2 pr-4 pl-2">
          <Link href={`/toko/${slug}`} aria-label="Kembali ke katalog" className="grid size-12 place-items-center">
            <ArrowLeft aria-hidden />
          </Link>
          <h1 className="truncate font-serif text-2xl">Pesanan Saya · {toko.nama}</h1>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-5 pt-6">
        <DaftarPesananPembeli slug={slug} namaToko={toko.nama ?? "Toko ini"} />
      </main>
    </div>
  );
}
