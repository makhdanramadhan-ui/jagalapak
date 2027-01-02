import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { hariIniWib } from "@/lib/agen/tanggal";
import { GalatApi } from "@/lib/db/galat";
import { akunPembeliSaya } from "@/lib/db/pembeli";
import { katalog, tokoUntukPengunjung } from "@/lib/db/publik";
import { gayaWarna } from "@/lib/warna";
import { FormulirPesanan } from "./formulir-pesanan";

export const metadata: Metadata = { title: "Pesan" };

export default async function HalamanPesan({ params, searchParams }: PageProps<"/toko/[slug]/pesan">) {
  const [{ slug }, { kue }] = await Promise.all([params, searchParams]);
  const { toko, milikSendiri } = await tokoUntukPengunjung(slug).catch((galat: unknown) => {
    if (galat instanceof GalatApi && galat.code === "tidak_ditemukan") notFound();
    throw galat;
  });
  if (!milikSendiri) {
    const { akun } = await akunPembeliSaya();
    if (!akun) {
      const tujuan = `/toko/${slug}/pesan${typeof kue === "string" ? `?kue=${encodeURIComponent(kue)}` : ""}`;
      redirect(`/toko/${slug}/masuk?lanjut=${encodeURIComponent(tujuan)}`);
    }
  }
  const { produk } = await katalog(toko);
  const tersedia = produk.filter((p) => p.cara_jual === "preorder" || p.stok > 0);
  const dipilih = tersedia.find((p) => p.id === kue);

  return (
    <div data-warna={toko.warna} style={gayaWarna(toko.warna)} className="min-h-dvh bg-toko-muda pb-36">
      <header className="bg-toko text-white">
        <div className="mx-auto flex max-w-2xl items-center gap-1 py-2 pr-4 pl-2">
          <Link href={`/toko/${slug}`} aria-label="Kembali ke katalog" className="grid size-12 place-items-center">
            <ArrowLeft aria-hidden />
          </Link>
          <h1 className="truncate font-serif text-2xl">{toko.nama}</h1>
        </div>
      </header>
      <FormulirPesanan
        slug={slug}
        kue={dipilih ? [dipilih, ...tersedia.filter((p) => p !== dipilih)] : tersedia}
        awal={dipilih?.id}
        hariIni={hariIniWib()}
        jarakPreorder={toko.minimal_hari_pesan ?? 0}
        jamBuka={toko.jam_buka}
        ongkir={toko.ongkir}
        wilayahAntar={toko.wilayah_antar}
      />
    </div>
  );
}
