import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Gelembung } from "@/components/chat/gelembung";
import { Merek } from "@/components/ui/merek";
import { TautanTombol } from "@/components/ui/tombol";

const TOKO_CONTOH = [
  { slug: "kue-bunda", nama: "Kue Bunda" },
  { slug: "dapur-rani", nama: "Dapur Rani" },
];

const PESANAN_CONTOH = [
  { kue: "Kue ulang tahun cokelat", rincian: "Tulisan: Selamat Ulang Tahun Dita", harga: "Rp185.000" },
  { kue: "2 brownies panggang", rincian: "Siap diambil", harga: "Rp110.000" },
];

export default function HalamanDepan() {
  return (
    <>
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
        <Merek />
        <TautanTombol ragam="polos" href="/masuk">
          Masuk
        </TautanTombol>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pt-6 pb-20 sm:px-8 lg:grid-cols-[1fr_1.1fr] lg:gap-14 lg:pt-10">
          <div>
            <h1 className="font-serif text-5xl leading-[1.04] font-medium tracking-[-0.03em] sm:text-6xl lg:text-7xl">
              Kakak bikin kuenya, chat pesanannya kami jaga.
            </h1>
            <p className="mt-6 max-w-[42ch] text-xl text-redup">
              Cukup mengobrol sebentar, toko kue Kakak punya katalog dan asisten yang melayani pembeli.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <TautanTombol href="/daftar">Buat toko gratis</TautanTombol>
              <TautanTombol ragam="garis" href="/toko/kue-bunda">
                Lihat toko contoh
              </TautanTombol>
            </div>
          </div>
          <Image
            src="/kue-depan.jpg"
            alt="Kue bundt cokelat di atas dudukan merah muda"
            width={960}
            height={640}
            priority
            sizes="(min-width: 1024px) 600px, 100vw"
            className="aspect-[4/3] w-full rounded-2xl object-cover object-left lg:aspect-square"
          />
        </section>

        <section className="border-y border-garis bg-putih">
          <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
            <h2 className="max-w-[20ch] font-serif text-4xl font-medium tracking-[-0.025em] sm:text-5xl">
              Chat pembeli jadi pesanan yang tinggal diterima
            </h2>
            <div className="mt-12 grid items-start gap-12 lg:grid-cols-2 lg:gap-20">
              <div className="space-y-3">
                <Gelembung milikSaya={false}>Kak mau kue ultah cokelat buat Sabtu, sama brownies 2</Gelembung>
                <Gelembung milikSaya>Bisa, Kak! Brownies ada, Sabtu juga masih kosong. Tulisan di kuenya apa?</Gelembung>
                <Gelembung milikSaya={false}>Selamat Ulang Tahun Dita</Gelembung>
                <Gelembung milikSaya>Totalnya Rp295.000, diambil Sabtu. Sudah benar, Kak?</Gelembung>
                <Gelembung milikSaya={false}>bener kak</Gelembung>
              </div>
              <div className="border-t-2 border-tinta">
                <ul className="divide-y divide-garis">
                  {PESANAN_CONTOH.map(({ kue, rincian, harga }) => (
                    <li key={kue} className="flex justify-between gap-6 py-5">
                      <div>
                        <p className="text-lg font-semibold">{kue}</p>
                        <p className="text-redup">{rincian}</p>
                      </div>
                      <p className="shrink-0 tabular-nums">{harga}</p>
                    </li>
                  ))}
                </ul>
                <p className="flex items-baseline justify-between border-t border-tinta py-5 text-lg">
                  Diambil Sabtu
                  <span className="font-serif text-3xl tabular-nums">Rp295.000</span>
                </p>
                <p className="text-lg">Asisten hanya menyiapkan. Yang menerima atau menolak tetap Kakak.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
          <h2 className="font-serif text-4xl font-medium tracking-[-0.025em] sm:text-5xl">Coba jadi pembeli</h2>
          <ul className="mt-10 divide-y divide-garis border-y border-garis">
            {TOKO_CONTOH.map(({ slug, nama }) => (
              <li key={slug}>
                <Link
                  href={`/toko/${slug}`}
                  className="group flex items-center justify-between gap-4 py-7 font-serif text-3xl tracking-[-0.02em] sm:text-4xl"
                >
                  <span className="decoration-1 underline-offset-8 group-hover:underline">{nama}</span>
                  <ArrowRight
                    aria-hidden
                    strokeWidth={1.5}
                    className="size-8 transition-transform duration-200 ease-out group-hover:translate-x-1"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="border-t border-garis">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 sm:px-8">
          <Merek />
          <TautanTombol href="/daftar">Buat toko gratis</TautanTombol>
        </div>
      </footer>
    </>
  );
}
