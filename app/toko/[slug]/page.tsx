import { ArrowLeft, Clock, LogIn, MapPin, MessageCircle, ShoppingBag } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { FotoKue } from "@/components/ui/foto-kue";
import { HargaKue } from "@/components/ui/harga-kue";
import { LogoToko } from "@/components/ui/logo-toko";
import { Tenda } from "@/components/ui/tenda";
import { TautanTombol } from "@/components/ui/tombol";
import { GalatApi } from "@/lib/db/galat";
import { akunPembeliSaya } from "@/lib/db/pembeli";
import { katalog, tokoUntukPengunjung } from "@/lib/db/publik";
import { saranChat } from "@/lib/saran-chat";
import { tulisJumlah } from "@/lib/satuan";
import type { Katalog, ProdukPublik as Produk } from "@/lib/tipe";
import { gayaWarna } from "@/lib/warna";
import { ChatMelayang } from "./chat/chat-melayang";

const bacaKatalog = cache(async (slug: string) => {
  try {
    const { toko, milikSendiri } = await tokoUntukPengunjung(slug);
    return { ...(await katalog(toko)), milikSendiri, aktif: toko.status === "aktif", terimaFoto: toko.cara_bayar === "di_muka" };
  } catch (galat) {
    if (galat instanceof GalatApi && galat.code === "tidak_ditemukan") return null;
    throw galat;
  }
});

export async function generateMetadata({ params }: PageProps<"/toko/[slug]">): Promise<Metadata> {
  const isi = await bacaKatalog((await params).slug);
  return isi ? { title: isi.toko.nama, description: isi.toko.deskripsi || `Pesan kue dari ${isi.toko.nama}` } : {};
}

function alamatWhatsapp(nomor: string): string {
  return `https://wa.me/${nomor.replace(/\D/g, "")}?text=${encodeURIComponent("Halo, saya mau pesan kue")}`;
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
            <HargaKue kue={kue} className="text-xl font-bold text-toko" />
            {kue.cara_jual === "siap" && <p className="text-redup">{kue.stok > 0 ? `Sisa ${tulisJumlah(kue.stok, kue)}` : "Sedang habis"}</p>}
          </div>
          {bisaDipesan && (
            <TautanTombol ragam="toko" href={`/toko/${toko.slug}/pesan?kue=${kue.id}`} aria-label={`Pesan ${kue.nama}`}>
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
  const { slug } = await params;
  const [isi, { akun }] = await Promise.all([bacaKatalog(slug), akunPembeliSaya()]);
  if (!isi) notFound();
  const { toko, produk, milikSendiri, aktif, terimaFoto } = isi;

  const tokoContoh = slug === "kue-bunda";
  const tampilBarAtas = tokoContoh || milikSendiri;

  return (
    <div
      data-warna={toko.warna}
      style={gayaWarna(toko.warna)}
      className="min-h-dvh bg-toko-muda pb-32"
    >
      {tampilBarAtas && (
        <div className="bg-putih">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 px-5">
            {tokoContoh ? (
              <TautanTombol ragam="polos" href="/">
                <ArrowLeft aria-hidden className="size-5" />
                <span>
                  Halaman utama<span className="max-sm:hidden"> Kuelola</span>
                </span>
              </TautanTombol>
            ) : (
              <span />
            )}
            {milikSendiri && (
              <div className="contents items-center gap-x-4 sm:flex">
                <span className="max-sm:order-last max-sm:w-full max-sm:pb-3">{aktif ? "Ini website katalog untuk pembeli" : "Toko Anda belum dibuka"}</span>
                <TautanTombol ragam="polos" href={aktif ? "/dashboard" : "/mulai"}>
                  {aktif ? (
                    <span>
                      <span className="max-sm:hidden">Masuk ke dashboard</span>
                      <span className="sm:hidden">Dashboard</span> admin
                    </span>
                  ) : (
                    "Lanjut siapkan"
                  )}
                </TautanTombol>
              </div>
            )}
          </div>
        </div>
      )}
      <Tenda />
      {!milikSendiri && (
        <div className="mx-auto flex max-w-6xl justify-end px-5 pt-4">
          <Link
            href={akun ? `/toko/${slug}/pesanan-saya` : `/toko/${slug}/masuk`}
            className="inline-flex min-h-10 items-center gap-2 rounded-full bg-putih/95 px-4 text-sm font-semibold text-toko shadow-sm ring-1 ring-toko/15 transition-all hover:bg-putih hover:ring-toko/35"
          >
            {akun ? (
              <>
                <ShoppingBag aria-hidden className="size-4" />
                <span>Pesanan saya</span>
                <span className="rounded-full bg-toko-muda px-2 py-0.5 text-xs font-semibold text-toko">
                  @{akun.username}
                </span>
              </>
            ) : (
              <>
                <LogIn aria-hidden className="size-4" />
                <span>Masuk</span>
              </>
            )}
          </Link>
        </div>
      )}
      <header className="mx-auto max-w-3xl px-5 pt-6 text-center sm:pt-10">
        {toko.logo_url && <LogoToko url={toko.logo_url} className="mx-auto mb-5 size-32 sm:size-40" />}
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

      {toko.nomor_whatsapp ? (
        <TautanTombol
          ragam="toko"
          href={alamatWhatsapp(toko.nomor_whatsapp)}
          className="fixed inset-x-5 bottom-5 z-10 min-h-14 shadow-[0_10px_24px_-8px_rgb(59_23_32/0.5)] md:right-6 md:bottom-6 md:left-auto md:px-8"
        >
          <MessageCircle aria-hidden className="size-5" />
          Tanya AI / pesan lewat chat
        </TautanTombol>
      ) : (
        <ChatMelayang
          slug={slug}
          nama={toko.nama ?? ""}
          terimaFoto={terimaFoto}
          saran={saranChat(produk)}
          wajibMasuk={!milikSendiri && !akun}
        />
      )}
    </div>
  );
}
