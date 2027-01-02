import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LogoToko } from "@/components/ui/logo-toko";
import { GalatApi } from "@/lib/db/galat";
import { tujuanTokoSah } from "@/lib/db/masuk";
import { akunPembeliSaya } from "@/lib/db/pembeli";
import { tokoUntukPengunjung } from "@/lib/db/publik";
import { gayaWarna } from "@/lib/warna";
import { FormulirMasukPembeli } from "./formulir-masuk-pembeli";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Masuk Pembeli" };

export default async function HalamanMasukPembeli({ params, searchParams }: PageProps<"/toko/[slug]/masuk">) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const { toko } = await tokoUntukPengunjung(slug).catch((galat: unknown) => {
    if (galat instanceof GalatApi && galat.code === "tidak_ditemukan") notFound();
    throw galat;
  });
  const { pengguna, akun } = await akunPembeliSaya();
  const lanjutMentah = typeof query.lanjut === "string" ? query.lanjut : null;
  const lanjut = tujuanTokoSah(lanjutMentah) ?? `/toko/${slug}/pesanan-saya`;
  const tgKode = typeof query.tg === "string" && /^[a-f0-9]{16,64}$/.test(query.tg) ? query.tg : null;

  return (
    <div data-warna={toko.warna} style={gayaWarna(toko.warna)} className="min-h-dvh bg-toko-muda pb-16">
      <header className="bg-toko text-white">
        <div className="mx-auto flex max-w-lg items-center gap-1 py-2 pr-4 pl-2">
          <Link href={`/toko/${slug}`} aria-label="Kembali ke katalog" className="grid size-12 place-items-center">
            <ArrowLeft aria-hidden />
          </Link>
          <h1 className="truncate font-serif text-2xl">{toko.nama}</h1>
        </div>
      </header>
      <main className="mx-auto max-w-md px-5 pt-10">
        {toko.logo_url && <LogoToko url={toko.logo_url} className="mx-auto mb-5 size-20" />}
        <FormulirMasukPembeli
          slug={slug}
          namaToko={toko.nama ?? "Toko ini"}
          lanjut={lanjut}
          tgKode={tgKode}
          penggunaAwal={pengguna}
          akunAwal={akun}
        />
      </main>
    </div>
  );
}
