"use client";

import { ArrowRight, ChevronRight, CircleHelp, Menu, MessageCircle, Store, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Merek } from "@/components/ui/merek";
import { Tenda } from "@/components/ui/tenda";
import { TautanTombol } from "@/components/ui/tombol";
import { supabaseBrowser } from "@/lib/klien/supabase";

type TokoMasuk = {
  nama: string | null;
  slug: string | null;
  status: "persiapan" | "aktif";
};

const NAV_BERANDA = [
  {
    href: "#cara-kerja",
    label: "Cara kerja",
    ringkas: "Satu percakapan jadi tiga hasil",
    Ikon: MessageCircle,
  },
  {
    href: "#toko-contoh",
    label: "Toko contoh",
    ringkas: "Lihat katalog & chat Kue Bunda",
    Ikon: Store,
  },
  {
    href: "#tanya-jawab",
    label: "Tanya jawab",
    ringkas: "5 pertanyaan penjual kue",
    Ikon: CircleHelp,
  },
] as const;

export function HeaderBeranda() {
  const [buka, setBuka] = useState(false);
  const [tergulir, setTergulir] = useState(false);
  const [tokoMasuk, setTokoMasuk] = useState<TokoMasuk | null>(null);
  const tombolMenuRef = useRef<HTMLButtonElement>(null);
  const tombolTutupRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const cekGulir = () => setTergulir(window.scrollY > 16);
    cekGulir();
    window.addEventListener("scroll", cekGulir, { passive: true });
    return () => window.removeEventListener("scroll", cekGulir);
  }, []);

  useEffect(() => {
    let aktif = true;
    const supabase = supabaseBrowser();

    async function cekSesi() {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        if (aktif) setTokoMasuk(null);
        return;
      }
      try {
        const res = await fetch("/api/toko-saya", { cache: "no-store" });
        if (!res.ok) {
          if (aktif) setTokoMasuk(null);
          return;
        }
        const json = (await res.json()) as { data?: TokoMasuk };
        if (aktif && json.data) setTokoMasuk(json.data);
      } catch {
        // Tetap tampilkan tombol standar jika gagal memeriksa sesi
      }
    }

    void cekSesi();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, sesi) => {
      if (!sesi) {
        setTokoMasuk(null);
      } else {
        void cekSesi();
      }
    });

    return () => {
      aktif = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!buka) return;
    const overflowAwal = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    tombolTutupRef.current?.focus();

    const padaTombol = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setBuka(false);
        tombolMenuRef.current?.focus();
      }
    };
    const padaLebar = () => {
      if (window.innerWidth >= 1024) setBuka(false);
    };

    window.addEventListener("keydown", padaTombol);
    window.addEventListener("resize", padaLebar);
    return () => {
      document.body.style.overflow = overflowAwal;
      window.removeEventListener("keydown", padaTombol);
      window.removeEventListener("resize", padaLebar);
    };
  }, [buka]);

  const tutup = () => {
    setBuka(false);
    tombolMenuRef.current?.focus();
  };

  const tokoAktif = tokoMasuk?.status === "aktif";
  const tujuanMasuk = tokoAktif ? "/dashboard" : "/mulai";
  const urlTokoSaya = tokoAktif && tokoMasuk.slug ? `/toko/${tokoMasuk.slug}` : null;

  return (
    <>
      <header
        className={`sticky top-0 z-40 transition-[background-color,box-shadow,border-color] duration-200 ${
          tergulir
            ? "border-b border-garis/80 bg-kertas/90 shadow-[0_10px_28px_-16px_rgb(59_23_32/0.22)] backdrop-blur-md"
            : "border-b border-transparent bg-lembut"
        }`}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3 sm:px-8 sm:py-3.5 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:gap-4">
          <div className="shrink-0 justify-self-start">
            <Merek className="whitespace-nowrap sm:text-3xl" />
          </div>

          <nav aria-label="Navigasi beranda" className="hidden lg:block">
            <ul className="flex items-center gap-1 rounded-full border border-garis bg-putih/95 p-1.5 shadow-[0_8px_22px_-12px_rgb(59_23_32/0.22)]">
              {NAV_BERANDA.map(({ href, label, Ikon }) => (
                <li key={href}>
                  <a
                    href={href}
                    className="inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-sm font-medium text-tinta transition-colors duration-150 hover:bg-lembut hover:text-beri"
                  >
                    <Ikon aria-hidden className="size-4 text-redup" />
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          {/* Desktop actions */}
          <div className="hidden items-center justify-end gap-2.5 lg:flex">
            {tokoMasuk ? (
              <>
                {urlTokoSaya && (
                  <TautanTombol ragam="garis" href={urlTokoSaya}>
                    Lihat toko
                  </TautanTombol>
                )}
                <TautanTombol href={tujuanMasuk}>
                  {tokoAktif ? "Dashboard" : "Lanjut siapkan"}
                  <ArrowRight aria-hidden className="size-4" />
                </TautanTombol>
              </>
            ) : (
              <>
                <TautanTombol ragam="garis" href="/masuk">
                  Masuk
                </TautanTombol>
                <TautanTombol href="/daftar">Daftar</TautanTombol>
              </>
            )}
          </div>

          {/* Mobile actions */}
          <div className="flex shrink-0 items-center justify-end gap-2 lg:hidden">
            {tokoMasuk ? (
              <TautanTombol href={tujuanMasuk} className="min-h-11 px-4 text-sm">
                {tokoAktif ? "Dashboard" : "Siapkan toko"}
              </TautanTombol>
            ) : (
              <TautanTombol ragam="garis" href="/masuk" className="min-h-11 px-4 text-sm">
                Masuk
              </TautanTombol>
            )}
            <button
              ref={tombolMenuRef}
              type="button"
              onClick={() => setBuka(true)}
              aria-label="Buka menu navigasi"
              aria-expanded={buka}
              aria-controls="sidebar-beranda"
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-garis-tegas bg-putih text-tinta transition-[background-color,border-color,color,transform] duration-150 hover:border-beri hover:text-beri active:scale-[0.97]"
            >
              <Menu aria-hidden className="size-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile slide-over sidebar drawer */}
      <div
        aria-hidden={!buka}
        inert={!buka}
        className={`fixed inset-0 z-50 lg:hidden ${buka ? "pointer-events-auto" : "pointer-events-none"}`}
      >
        <div
          onClick={tutup}
          className={`absolute inset-0 bg-tinta/40 backdrop-blur-[2px] transition-opacity duration-200 ${
            buka ? "opacity-100" : "opacity-0"
          }`}
        />

        <aside
          id="sidebar-beranda"
          role="dialog"
          aria-modal="true"
          aria-label="Menu navigasi beranda"
          className={`absolute inset-y-0 right-0 flex w-[min(84vw,20.5rem)] flex-col overflow-hidden rounded-l-[28px] bg-kertas shadow-[-12px_0_32px_rgb(59_23_32/0.24)] transition-transform duration-250 ease-out ${
            buka ? "translate-x-0" : "translate-x-full"
          }`}
        >
          <div className="bg-lembut">
            <Tenda className="[&_.tenda]:h-8 [&_.tenda]:[--lebar:2rem]" />
            <div className="flex items-center justify-between px-5 pt-4 pb-4">
              <Merek className="text-xl" />
              <button
                ref={tombolTutupRef}
                type="button"
                onClick={tutup}
                aria-label="Tutup menu navigasi"
                className="inline-flex size-11 items-center justify-center rounded-full border border-garis bg-putih text-tinta transition-colors hover:border-beri hover:text-beri"
              >
                <X aria-hidden className="size-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-5">
            <nav aria-label="Navigasi halaman">
              <p className="px-1 text-xs font-bold tracking-[0.08em] text-redup uppercase">Navigasi</p>
              <ul className="mt-3 space-y-2.5">
                {NAV_BERANDA.map(({ href, label, ringkas, Ikon }, indeks) => (
                  <li key={href}>
                    <a
                      href={href}
                      onClick={() => setBuka(false)}
                      className="group flex min-h-16 items-center gap-3 rounded-2xl bg-putih px-3 py-2.5 transition-colors hover:bg-lembut/70"
                    >
                      <span
                        className={`inline-flex size-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
                          indeks === 0
                            ? "bg-lembut text-beri"
                            : "bg-kertas text-tinta group-hover:bg-lembut group-hover:text-beri"
                        }`}
                      >
                        <Ikon aria-hidden className="size-4.5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-semibold text-tinta group-hover:text-beri">{label}</span>
                        <span className="block truncate text-xs text-redup">{ringkas}</span>
                      </span>
                      <ChevronRight aria-hidden className="size-4 shrink-0 text-redup group-hover:text-beri" />
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

            <div className="my-5 border-t border-garis" />

            <div data-warna="cokelat">
              <p className="px-1 text-xs font-bold tracking-[0.08em] text-redup uppercase">Coba jadi pembeli</p>
              <Link
                href="/toko/kue-bunda"
                onClick={() => setBuka(false)}
                className="group mt-3 block rounded-3xl bg-lembut p-4 transition-colors hover:bg-lembut/80"
              >
                <p className="font-serif text-xl text-toko">Toko Kue Bunda</p>
                <p className="mt-1 text-xs leading-relaxed text-redup">
                  Coba lihat katalog dan chat AI tanpa perlu buat akun.
                </p>
                <span className="mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-full bg-putih px-4 text-xs font-semibold text-toko">
                  Buka toko
                  <ArrowRight aria-hidden className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            </div>
          </div>

          <div className="border-t border-garis bg-putih px-5 pt-4 pb-6">
            {tokoMasuk ? (
              <>
                <TautanTombol href={tujuanMasuk} onClick={() => setBuka(false)} className="w-full">
                  {tokoAktif ? "Buka dashboard" : "Lanjut siapkan toko"}
                  <ArrowRight aria-hidden className="size-4" />
                </TautanTombol>
                {urlTokoSaya && (
                  <TautanTombol ragam="garis" href={urlTokoSaya} onClick={() => setBuka(false)} className="mt-2.5 w-full">
                    Lihat toko saya
                  </TautanTombol>
                )}
              </>
            ) : (
              <>
                <TautanTombol href="/daftar" onClick={() => setBuka(false)} className="w-full">
                  Buat toko gratis
                </TautanTombol>
                <TautanTombol ragam="garis" href="/masuk" onClick={() => setBuka(false)} className="mt-2.5 w-full">
                  Masuk ke toko
                </TautanTombol>
              </>
            )}
            <p className="mt-4 text-center text-xs text-redup">
              © 2026 Kuelola ·{" "}
              <Link href="/privasi" onClick={() => setBuka(false)} className="underline underline-offset-4 hover:text-beri">
                Kebijakan privasi
              </Link>
            </p>
          </div>
        </aside>
      </div>
    </>
  );
}
