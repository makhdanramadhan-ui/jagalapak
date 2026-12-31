import { Clock, MapPin } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { FotoKue } from "@/components/ui/foto-kue";
import { TautanTombol } from "@/components/ui/tombol";
import { GalatApi } from "@/lib/db/galat";
import { katalog, tokoUntukPengunjung } from "@/lib/db/publik";
import { rupiah } from "@/lib/format";
import type { Katalog, Produk } from "@/lib/tipe";

const bacaKatalog = cache(async (slug: string) => {
  try {
    const { toko, milikSendiri } = await tokoUntukPengunjung(slug);
    return { ...(await katalog(toko)), milikSendiri, aktif: toko.status === "aktif" };
  } catch (galat) {
    if (galat instanceof GalatApi && galat.code === "tidak_ditemukan") return null;
    throw galat;
  }
});

export async function generateMetadata({ params }: PageProps<"/toko/[slug]">): Promise<Metadata> {
  const isi = await bacaKatalog((await params).slug);
  return isi ? { title: isi.toko.nama, description: isi.toko.deskripsi || `Pesan kue dari ${isi.toko.nama}` } : {};
}

function alamatPesan({ slug, nomor_whatsapp }: Katalog["toko"], kue?: Produk): string {
  const pesan = kue ? `Halo, saya mau pesan ${kue.nama}` : "Halo, saya mau pesan kue";
  return nomor_whatsapp
    ? `https://wa.me/${nomor_whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(pesan)}`
    : `/toko/${slug}/chat${kue ? `?kue=${kue.id}` : ""}`;
}

function keterangan({ cara_jual, stok }: Produk): string {
  if (cara_jual === "preorder") return "Dibuat setelah dipesan";
  return stok > 0 ? `Siap diambil, sisa ${stok}` : "Sedang habis";
}

export default async function HalamanKatalog({ params }: PageProps<"/toko/[slug]">) {
  const isi = await bacaKatalog((await params).slug);
  if (!isi) notFound();
  const { toko, produk, milikSendiri, aktif } = isi;

  return (
    <div data-warna={toko.warna} className="min-h-dvh pb-28">
      {milikSendiri && (
        <div className="flex flex-wrap items-center justify-center gap-x-4 border-b border-garis bg-putih px-4 text-center">
          <span>{aktif ? "Ini toko Kakak" : "Toko belum dibuka"}</span>
          <TautanTombol ragam="polos" href={aktif ? "/dashboard" : "/mulai"}>
            {aktif ? "Ke dashboard" : "Lanjut siapkan"}
          </TautanTombol>
        </div>
      )}
      <header className="bg-toko text-white">
        <div className="mx-auto max-w-5xl px-5 py-12 sm:py-16">
          <h1 className="font-serif text-5xl font-medium tracking-[-0.03em] sm:text-6xl">{toko.nama}</h1>
          {toko.deskripsi && <p className="mt-4 max-w-[55ch] text-lg text-white/90">{toko.deskripsi}</p>}
          <div className="mt-6 flex flex-col gap-2 text-white/90 sm:flex-row sm:gap-8">
            {toko.alamat && (
              <p className="flex items-start gap-2">
                <MapPin aria-hidden className="mt-0.5 size-5 shrink-0" />
                {toko.alamat}
              </p>
            )}
            {toko.jam_buka && (
              <p className="flex items-start gap-2">
                <Clock aria-hidden className="mt-0.5 size-5 shrink-0" />
                {toko.jam_buka}
              </p>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 pt-10">
        {produk.length === 0 && <p className="py-16 text-center text-lg text-redup">Belum ada kue</p>}
        <ul className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {produk.map((kue) => (
            <li key={kue.id} className="flex flex-col">
              <FotoKue
                url={kue.foto_url}
                nama={kue.nama}
                sizes="(min-width: 1024px) 320px, (min-width: 640px) 50vw, 100vw"
                className="aspect-[4/3] rounded-xl"
              />
              <div className="mt-4 flex items-baseline justify-between gap-4">
                <h2 className="font-serif text-2xl font-medium tracking-[-0.01em]">{kue.nama}</h2>
                <p className="shrink-0 font-semibold tabular-nums">{rupiah(kue.harga)}</p>
              </div>
              {kue.deskripsi && <p className="mt-1 text-redup">{kue.deskripsi}</p>}
              <div className="mt-auto flex items-center justify-between gap-4 pt-3">
                <p className="text-redup">{keterangan(kue)}</p>
                {(kue.cara_jual === "preorder" || kue.stok > 0) && (
                  <TautanTombol ragam="garis" href={alamatPesan(toko, kue)} aria-label={`Pesan ${kue.nama}`}>
                    Pesan
                  </TautanTombol>
                )}
              </div>
            </li>
          ))}
        </ul>
      </main>

      <div className="fixed inset-x-0 bottom-0 border-t border-garis bg-kertas px-5 py-3">
        <div className="mx-auto flex max-w-5xl justify-end">
          <TautanTombol ragam="toko" href={alamatPesan(toko)} className="w-full sm:w-auto">
            Tanya atau pesan lewat chat
          </TautanTombol>
        </div>
      </div>
    </div>
  );
}
