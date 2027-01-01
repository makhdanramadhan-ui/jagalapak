import { ArrowRight, Bell, Check, ChefHat, ChevronDown, Clock } from "lucide-react";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import logo from "@/app/icon.svg";
import { HeaderBeranda } from "@/components/beranda/header-beranda";
import { Gelembung } from "@/components/chat/gelembung";
import { Tenda } from "@/components/ui/tenda";
import { TautanTombol } from "@/components/ui/tombol";
import kueDepan from "@/public/kue-depan.jpg";
import bolu from "@/supabase/contoh/foto/bolu-marmer.jpg";
import brownies from "@/supabase/contoh/foto/brownies.jpg";
import cupcakeCeri from "@/supabase/contoh/foto/cupcake-ceri.jpg";
import kueUlangTahun from "@/supabase/contoh/foto/kue-ulang-tahun.jpg";
import redVelvet from "@/supabase/contoh/foto/red-velvet.jpg";

type Foto = { gambar: StaticImageData; alt: string };

const FOTO_KUE_BUNDA: Foto[] = [
  { gambar: brownies, alt: "Potongan brownies cokelat" },
  { gambar: bolu, alt: "Bolu marmer pandan" },
  { gambar: kueUlangTahun, alt: "Kue ulang tahun cokelat" },
];

const PESANAN_CONTOH = [
  { kue: "Kue ulang tahun cokelat", rincian: "Tulisan: Selamat Ulang Tahun Dita", harga: "Rp185.000" },
  { kue: "2 brownies panggang", rincian: "", harga: "Rp110.000" },
];

const KEUNGGULAN = [
  {
    judul: "Cek bukti bayar",
    ringkas: "Cocokkan QRIS & transfer",
    Ikon: Check,
    wadah: "bg-pandan-muda text-pandan",
  },
  {
    judul: "Ambil atau diantar",
    ringkas: "Atur jam, ongkir & libur",
    Ikon: Clock,
    wadah: "bg-kunyit-muda text-kunyit",
  },
  {
    judul: "Asisten dashboard",
    ringkas: "Ubah harga & stok via chat",
    Ikon: ChefHat,
    wadah: "bg-lembut text-beri",
  },
  {
    judul: "Notifikasi di HP",
    ringkas: "Langsung tahu pesanan baru",
    Ikon: Bell,
    wadah: "bg-[#e3edf7] text-[#2a5583]",
  },
] as const;

const FAQ_BERANDA = [
  {
    tanya: "Apakah AI bisa menerima pesanan sendiri tanpa izin saya?",
    jawab:
      "Tidak. AI hanya menjawab pertanyaan pembeli dan mencatat rincian pesanan. Semua pesanan baru tetap masuk ke dashboard agar Anda sendiri yang memutuskan Terima atau Tolak.",
  },
  {
    tanya: "Apakah pembeli harus buat akun atau unduh aplikasi?",
    jawab:
      "Tidak perlu. Anda cukup membagikan link toko Kuelola ke pembeli atau menaruhnya di bio media sosial. Pembeli langsung bisa melihat katalog, chat AI, dan memesan tanpa login.",
  },
  {
    tanya: "Bagaimana kalau hari tertentu saya libur atau pesanan sudah penuh?",
    jawab:
      "Anda bisa mengatur hari buka, tanggal libur, dan batas pesanan pre-order per hari di menu Toko. AI akan otomatis menolak tanggal yang tutup atau sudah penuh.",
  },
  {
    tanya: "Uang pembayaran dari pembeli masuk ke mana?",
    jawab:
      "Langsung ke rekening bank atau QRIS milik toko Anda sendiri. Kuelola tidak menahan dana pembayaran — pembeli cukup kirim foto bukti transfer dan Anda tinggal cek di dashboard.",
  },
  {
    tanya: "Apakah saya perlu paham teknologi untuk menyiapkan toko?",
    jawab:
      "Tidak perlu. Saat pertama masuk, Anda cukup mengobrol santai dengan asisten pendamping — jawab pertanyaan soal nama toko, daftar kue, dan jadwal buka, lalu toko langsung siap dibuka.",
  },
] as const;

function Jendela({ foto, sizes, className, segera }: { foto: Foto; sizes: string; className: string; segera?: boolean }) {
  return (
    <div className={`relative overflow-hidden [border-radius:50%_50%_1.5rem_1.5rem/var(--lengkung)_var(--lengkung)_1.5rem_1.5rem] border-[6px] border-putih shadow-[0_18px_40px_-18px_rgb(59_23_32/0.45)] ${className}`}>
      <Image src={foto.gambar} alt={foto.alt} fill sizes={sizes} priority={segera} placeholder="blur" className="object-cover" />
    </div>
  );
}

export default function HalamanDepan() {
  return (
    <>
      <div className="bg-lembut pb-2 sm:pb-3.5">
        <Tenda />
      </div>
      <HeaderBeranda />
      <div className="bg-lembut">
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pt-6 pb-16 sm:px-8 sm:pt-8 sm:pb-20 lg:grid-cols-[1.05fr_1fr] lg:gap-12 lg:pt-8 lg:pb-24">
          <div className="max-lg:text-center">
            <h1 className="font-serif text-[2.5rem] leading-[1.08] tracking-[-0.02em] text-beri sm:text-6xl lg:text-[4.25rem]">
              Anda membuat kuenya, kami melayani pembelinya
            </h1>
            <p className="mt-5 max-w-[44ch] text-lg text-tinta sm:mt-6 sm:text-xl max-lg:mx-auto">
              Ceritakan toko Anda lewat chat. Hasilnya website katalog, dashboard pesanan, dan asisten AI yang membalas pembeli.
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:mt-8 sm:flex-row max-lg:justify-center">
              <TautanTombol href="/daftar">Buat toko gratis</TautanTombol>
              <a
                href="#toko-contoh"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-garis-tegas bg-putih px-5 text-base font-semibold text-tinta transition-[background-color,border-color,color,transform] duration-150 ease-out hover:border-beri hover:text-beri active:scale-[0.98]"
              >
                Lihat toko contoh
              </a>
            </div>
          </div>
          <div className="mx-auto grid w-full max-w-lg grid-cols-[1.55fr_1fr] items-end gap-4">
            <Jendela
              foto={{ gambar: kueDepan, alt: "Kue bundt cokelat di atas dudukan merah muda" }}
              sizes="(min-width: 640px) 320px, 60vw"
              className="aspect-[3/4.4] [--lengkung:34%] [&_img]:object-[22%_50%]"
              segera
            />
            <div className="space-y-4">
              <Jendela foto={{ gambar: cupcakeCeri, alt: "Cupcake dengan ceri" }} sizes="200px" className="aspect-[3/3.7] [--lengkung:40.5%]" />
              <Jendela foto={{ gambar: redVelvet, alt: "Potongan red velvet" }} sizes="200px" className="aspect-[3/3.7] [--lengkung:40.5%]" />
            </div>
          </div>
        </section>
      </div>

      <main>
        <section id="cara-kerja" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-20 sm:px-8 sm:py-28">
          <h2 className="mx-auto max-w-[18ch] text-center font-serif text-4xl leading-tight tracking-[-0.015em] text-beri sm:text-5xl">
            Chat pembeli langsung jadi pesanan
          </h2>
          <p className="mx-auto mt-4 max-w-[54ch] text-center text-base leading-relaxed text-redup sm:text-lg">
            Asisten AI langsung menjawab pertanyaan, mengecek stok serta jadwal toko, lalu merangkum pesanannya rapi di dashboard Anda.
          </p>

          <div className="mt-12 grid items-center gap-12 lg:mt-14 lg:grid-cols-[1.15fr_1fr] lg:gap-20">
            <div className="space-y-3 rounded-3xl bg-lembut p-5 sm:p-8">
              <Gelembung milikSaya={false}>Kak mau kue ultah cokelat buat Sabtu, sama brownies 2</Gelembung>
              <p className="pt-1 text-right text-sm font-semibold text-beri">Dijawab AI</p>
              <Gelembung milikSaya>Bisa, Kak! Brownies ada, Sabtu juga masih kosong. Tulisan di kuenya apa?</Gelembung>
              <Gelembung milikSaya={false}>Selamat Ulang Tahun Dita</Gelembung>
              <Gelembung milikSaya>Totalnya Rp295.000, diambil Sabtu. Sudah benar, Kak?</Gelembung>
              <Gelembung milikSaya={false}>bener kak</Gelembung>
            </div>
            <div className="mx-auto w-full max-w-sm rotate-1 drop-shadow-[0_14px_22px_rgb(59_23_32/0.18)]">
              <div className="tepi-struk bg-putih px-7 py-10">
                <p className="text-center font-serif text-2xl">Pesanan baru</p>
                <p className="mt-1 text-center text-sm text-redup">Anda yang memutuskan: terima atau tolak</p>
                <ul className="mt-5 space-y-4 border-y border-dashed border-garis-tegas py-5">
                  {PESANAN_CONTOH.map(({ kue, rincian, harga }) => (
                    <li key={kue} className="flex justify-between gap-6">
                      <div>
                        <p className="font-semibold">{kue}</p>
                        {rincian && <p className="text-redup">{rincian}</p>}
                      </div>
                      <p className="shrink-0 tabular-nums">{harga}</p>
                    </li>
                  ))}
                </ul>
                <p className="flex items-baseline justify-between py-5">
                  Diambil Sabtu <span className="text-2xl font-bold tabular-nums">Rp295.000</span>
                </p>
                <div aria-hidden className="grid grid-cols-[1fr_1.85fr] gap-2.5">
                  <span className="inline-flex min-h-11 items-center justify-center rounded-full border border-bahaya bg-putih px-4 text-sm font-semibold text-bahaya">
                    Tolak
                  </span>
                  <span className="inline-flex min-h-11 items-center justify-center rounded-full bg-pandan px-4 text-sm font-semibold text-white">
                    Terima pesanan
                  </span>
                </div>
                <p className="mt-3 text-center text-xs font-semibold text-pandan">
                  Stok terpotong &amp; nota terkirim otomatis
                </p>
              </div>
            </div>
          </div>

          <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:mt-16 lg:grid-cols-4">
            {KEUNGGULAN.map(({ judul, ringkas, Ikon, wadah }) => (
              <li key={judul} className="flex items-center gap-3.5 rounded-3xl bg-putih p-4">
                <span className={`inline-flex size-12 shrink-0 items-center justify-center rounded-2xl ${wadah}`}>
                  <Ikon aria-hidden className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="font-semibold text-tinta">{judul}</p>
                  <p className="text-sm text-redup">{ringkas}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section id="toko-contoh" className="scroll-mt-24 bg-lembut">
          <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
            <h2 className="font-serif text-4xl tracking-[-0.015em] text-beri sm:text-5xl">Contoh toko yang sudah jadi</h2>
            <p className="mt-4 max-w-[48ch] text-xl">Lengkap dengan website dan asisten AI.</p>
            <Link href="/toko/kue-bunda" data-warna="cokelat" className="group mt-12 block overflow-hidden rounded-3xl bg-putih">
              <div className="relative">
                <Tenda className="absolute inset-x-0 top-0 z-10" />
                <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
                  {FOTO_KUE_BUNDA.map(({ gambar, alt }) => (
                    <div key={alt} className="relative aspect-[4/5] overflow-hidden last:max-sm:hidden lg:aspect-square">
                      <Image
                        src={gambar}
                        alt={alt}
                        fill
                        sizes="(min-width: 1152px) 362px, (min-width: 640px) 33vw, 50vw"
                        placeholder="blur"
                        className="object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                      />
                    </div>
                  ))}
                </div>
              </div>
              <div className="flex flex-col gap-5 px-6 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-8">
                <div>
                  <h3 className="font-serif text-3xl text-toko">Kue Bunda</h3>
                  <p className="mt-1 text-redup">Brownies, bolu marmer, dan kue ulang tahun</p>
                </div>
                <span className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-toko px-6 font-semibold text-white">
                  Lihat toko
                  <ArrowRight aria-hidden className="size-5 transition-transform duration-200 ease-out group-hover:translate-x-1" />
                </span>
              </div>
            </Link>
          </div>
        </section>

        <section id="tanya-jawab" aria-labelledby="tanya-jawab-judul" className="scroll-mt-24 bg-kertas">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 sm:px-8 sm:py-28 lg:grid-cols-[0.82fr_1.18fr] lg:items-start lg:gap-14">
            <div>
              <p className="text-xs font-bold tracking-[0.08em] text-beri uppercase">Tanya jawab</p>
              <h2
                id="tanya-jawab-judul"
                className="mt-3 font-serif text-4xl leading-tight tracking-[-0.015em] text-beri sm:text-5xl"
              >
                Pertanyaan yang sering ditanyakan
              </h2>
              <p className="mt-4 max-w-[38ch] text-base leading-relaxed text-redup sm:text-lg">
                Jawaban singkat untuk hal-hal yang paling sering ditanyakan penjual kue rumahan.
              </p>
              <div className="mt-8 rounded-3xl bg-lembut p-6">
                <p className="text-base font-bold text-tinta">Ingin coba langsung sebagai pembeli?</p>
                <p className="mt-1.5 text-sm leading-relaxed text-redup">
                  Buka toko contoh Kue Bunda untuk mencoba katalog dan mengobrol langsung dengan asisten AI tanpa perlu buat akun.
                </p>
                <TautanTombol href="/toko/kue-bunda/chat" className="mt-5 w-full sm:w-auto">
                  Coba chat Kue Bunda
                  <ArrowRight aria-hidden className="size-4" />
                </TautanTombol>
              </div>
            </div>

            <div className="space-y-3">
              {FAQ_BERANDA.map(({ tanya, jawab }, indeks) => (
                <details
                  key={tanya}
                  open={indeks === 0}
                  className="akordeon-faq group rounded-3xl bg-putih transition-shadow duration-150 open:shadow-[0_10px_28px_-18px_rgb(59_23_32/0.22)]"
                >
                  <summary className="flex min-h-14 list-none items-center justify-between gap-4 rounded-3xl px-6 py-4 text-left text-base font-semibold text-tinta sm:text-lg [&::-webkit-details-marker]:hidden">
                    <span>{tanya}</span>
                    <span
                      aria-hidden
                      className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-kertas text-redup transition-colors duration-150 group-open:bg-lembut group-open:text-beri"
                    >
                      <ChevronDown className="size-4 transition-transform duration-200 group-open:rotate-180" />
                    </span>
                  </summary>
                  <p className="px-6 pb-5 text-base leading-relaxed text-redup">{jawab}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="latar-footer relative overflow-hidden text-white">
        <svg
          aria-hidden
          viewBox="0 0 1440 84"
          preserveAspectRatio="none"
          className="pointer-events-none block h-10 w-full sm:h-16 lg:h-20"
        >
          <path
            d="M0,-2 H1440 V34 C1370,58 1280,12 1160,38 C940,88 760,-2 560,44 C360,92 180,4 0,52 Z"
            fill="var(--color-kertas)"
          />
          <path
            d="M0,62 C180,14 360,102 560,54 C760,8 940,98 1160,48 C1280,22 1370,68 1440,44"
            fill="none"
            stroke="var(--color-mentega)"
            strokeOpacity="0.38"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <div className="mx-auto max-w-6xl px-5 pt-10 pb-10 sm:px-8 sm:pt-14 sm:pb-14">
          <div className="grid gap-12 lg:grid-cols-[1.25fr_1fr] lg:items-start">
            <div>
              <h2 className="max-w-[16ch] font-serif text-4xl leading-tight tracking-[-0.015em] sm:text-5xl">
                Buka toko kue Anda hari ini
              </h2>
              <p className="mt-4 max-w-[46ch] text-base leading-relaxed text-kertas/85 sm:text-lg">
                Cukup mengobrol sebentar, asisten AI siap membantu melayani pembeli, mengecek stok dan tanggal, serta mencatat
                pesanan Anda.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link
                  href="/daftar"
                  className="inline-flex min-h-12 items-center rounded-full bg-mentega px-7 font-semibold text-tinta transition-colors hover:bg-white focus-visible:outline-white"
                >
                  Buat toko gratis
                </Link>
                <Link
                  href="/masuk"
                  className="inline-flex min-h-12 items-center rounded-full border border-white/45 px-6 font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline-white"
                >
                  Masuk
                </Link>
              </div>
              <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-kertas/85">
                {["Gratis untuk mulai", "Langsung jalan di browser", "Pesanan tetap Anda yang putuskan"].map((poin) => (
                  <li key={poin} className="inline-flex items-center gap-1.5">
                    <Check aria-hidden className="size-4 shrink-0 text-mentega" strokeWidth={2.5} />
                    {poin}
                  </li>
                ))}
              </ul>
            </div>

            <div className="grid grid-cols-2 gap-8 sm:gap-12">
              <div>
                <p className="text-xs font-bold tracking-[0.08em] text-mentega uppercase">Jelajahi</p>
                <ul className="mt-4 space-y-1">
                  {[
                    { href: "#cara-kerja", teks: "Cara kerja" },
                    { href: "#toko-contoh", teks: "Lihat toko contoh" },
                    { href: "#tanya-jawab", teks: "Tanya jawab" },
                    { href: "/daftar", teks: "Buat toko gratis" },
                  ].map(({ href, teks }) => (
                    <li key={href}>
                      {href.startsWith("#") ? (
                        <a
                          href={href}
                          className="inline-flex min-h-11 items-center text-kertas/90 hover:text-white hover:underline hover:underline-offset-4 focus-visible:outline-white"
                        >
                          {teks}
                        </a>
                      ) : (
                        <Link
                          href={href}
                          className="inline-flex min-h-11 items-center text-kertas/90 hover:text-white hover:underline hover:underline-offset-4 focus-visible:outline-white"
                        >
                          {teks}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-xs font-bold tracking-[0.08em] text-mentega uppercase">Coba jadi pembeli</p>
                <ul className="mt-4 space-y-1">
                  {[
                    { href: "/toko/kue-bunda", teks: "Katalog Kue Bunda" },
                    { href: "/toko/kue-bunda/chat", teks: "Chat AI Kue Bunda" },
                    { href: "/toko/kue-bunda/pesan", teks: "Pesan langsung" },
                    { href: "/masuk", teks: "Masuk ke toko" },
                  ].map(({ href, teks }) => (
                    <li key={href}>
                      <Link
                        href={href}
                        className="inline-flex min-h-11 items-center text-kertas/90 hover:text-white hover:underline hover:underline-offset-4 focus-visible:outline-white"
                      >
                        {teks}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <div className="mt-12 flex flex-wrap items-center justify-between gap-2 border-t border-white/20 pt-6 text-sm text-kertas/75">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <p>© 2026 Kuelola</p>
              <span aria-hidden>·</span>
              <Link
                href="/privasi"
                className="hover:text-white hover:underline hover:underline-offset-4 focus-visible:outline-white"
              >
                Kebijakan privasi
              </Link>
            </div>
            <p>Untuk penjual kue rumahan Indonesia</p>
          </div>

          <div className="mt-8 flex items-center justify-center gap-3 sm:mt-10 sm:gap-6 lg:gap-8">
            <div className="shrink-0 rounded-[24%] border-2 border-mentega/45 bg-beri-tua p-1.5 sm:border-4 sm:p-2.5">
              <Image src={logo} alt="" className="size-[clamp(2.75rem,12vw,11rem)]" />
            </div>
            <p className="font-serif text-[clamp(3.25rem,15.5vw,14.5rem)] leading-[0.88] tracking-[-0.03em] text-mentega select-none">
              Kuelola
            </p>
          </div>
        </div>
      </footer>
    </>
  );
}
