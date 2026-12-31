import { Clock, MapPin, MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { FotoKue } from "@/components/ui/foto-kue";
import { Tenda } from "@/components/ui/tenda";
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

function KartuKue({ kue, toko }: { kue: Produk; toko: Katalog["toko"] }) {
  const bisaDipesan = kue.cara_jual === "preorder" || kue.stok > 0;
  return (
    <li className="flex flex-col overflow-hidden rounded-3xl bg-putih">
      <FotoKue
        url={kue.foto_url}
        nama={kue.nama}
        sizes="(min-width: 1152px) 540px, (min-width: 640px) 50vw, 100vw"
        className="aspect-[3/2]"
      />
      <div className="flex flex-1 flex-col p-5">
        <h3 className="font-serif text-2xl leading-tight">{kue.nama}</h3>
        {kue.deskripsi && <p className="mt-2 text-redup">{kue.deskripsi}</p>}
        <div className="mt-auto flex items-end justify-between gap-4 pt-5">
          <div>
            <p className="text-xl font-bold text-toko tabular-nums">{rupiah(kue.harga)}</p>
            {kue.cara_jual === "siap" && <p className="text-redup">{kue.stok > 0 ? `Sisa ${kue.stok}` : "Sedang habis"}</p>}
          </div>
          {bisaDipesan && (
            <TautanTombol ragam="toko" href={alamatPesan(toko, kue)} aria-label={`Pesan ${kue.nama}`}>
              Pesan
            </TautanTombol>
          )}
        </div>
      </div>
    </li>
  );
}

function Etalase({ judul, kue, toko }: { judul: string; kue: Produk[]; toko: Katalog["toko"] }) {
  if (kue.length === 0) return null;
  return (
    <section className="mt-14">
      <h2 className="font-serif text-3xl text-toko">{judul}</h2>
      <ul className={`mt-6 grid gap-6 sm:grid-cols-2 ${kue.length > 2 ? "lg:grid-cols-3" : ""}`}>
        {kue.map((k) => (
          <KartuKue key={k.id} kue={k} toko={toko} />
        ))}
      </ul>
    </section>
  );
}

export default async function HalamanKatalog({ params }: PageProps<"/toko/[slug]">) {
  const isi = await bacaKatalog((await params).slug);
  if (!isi) notFound();
  const { toko, produk, milikSendiri, aktif } = isi;

  return (
    <div
      data-warna={toko.warna}
      className="min-h-dvh bg-toko-muda pb-32"
    >
      {milikSendiri && (
        <div className="flex flex-wrap items-center justify-center gap-x-4 bg-putih px-4 text-center">
          <span>{aktif ? "Ini toko Anda" : "Toko Anda belum dibuka"}</span>
          <TautanTombol ragam="polos" href={aktif ? "/dashboard" : "/mulai"}>
            {aktif ? "Ke dashboard" : "Lanjut siapkan"}
          </TautanTombol>
        </div>
      )}
      <Tenda />
      <header className="mx-auto max-w-3xl px-5 pt-10 text-center sm:pt-14">
        <h1 className="font-serif text-5xl leading-tight tracking-[-0.02em] text-toko sm:text-7xl">{toko.nama}</h1>
        {toko.deskripsi && <p className="mx-auto mt-4 max-w-[45ch] text-xl">{toko.deskripsi}</p>}
        <div className="mt-6 flex flex-col items-center gap-2 text-redup sm:flex-row sm:justify-center sm:gap-8">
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
      </header>

      <main className="mx-auto max-w-6xl px-5">
        {produk.length === 0 && <p className="py-20 text-center text-lg text-redup">Belum ada kue</p>}
        <Etalase judul="Siap diambil" kue={produk.filter((k) => k.cara_jual === "siap")} toko={toko} />
        <Etalase judul="Dibuat setelah dipesan" kue={produk.filter((k) => k.cara_jual === "preorder")} toko={toko} />
      </main>

      <div className="fixed inset-x-0 bottom-0 flex justify-center px-5 pb-5">
        <TautanTombol
          ragam="toko"
          href={alamatPesan(toko)}
          className="min-h-14 w-full shadow-[0_10px_24px_-8px_rgb(59_23_32/0.5)] sm:w-auto sm:px-8"
        >
          <MessageCircle aria-hidden className="size-5" />
          Tanya atau pesan lewat chat
        </TautanTombol>
      </div>
    </div>
  );
}
