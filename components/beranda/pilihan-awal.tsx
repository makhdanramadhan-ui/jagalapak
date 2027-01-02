"use client";

import { ArrowRight, Sparkles, X } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { TautanTombol } from "@/components/ui/tombol";

export function PilihanAwal() {
  const params = useSearchParams();
  const router = useRouter();
  const [ditutup, setDitutup] = useState(false);

  if (ditutup || params.get("masuk") !== "google_baru") return null;

  function nanti() {
    setDitutup(true);
    router.replace("/", { scroll: false });
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pilihan-awal-judul"
      className="fixed inset-0 z-50 grid place-items-center bg-tinta/45 p-4 backdrop-blur-[2px]"
    >
      <div className="muncul relative w-full max-w-md rounded-3xl border border-garis bg-putih p-6 shadow-[0_24px_56px_-18px_rgb(59_23_32/0.35)] sm:p-7">
        <button
          type="button"
          onClick={nanti}
          aria-label="Tutup"
          className="absolute top-4 right-4 inline-flex size-9 items-center justify-center rounded-full border border-garis bg-kertas text-redup hover:border-beri hover:text-beri"
        >
          <X aria-hidden className="size-4" />
        </button>

        <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-lembut text-beri">
          <Sparkles aria-hidden className="size-5" />
        </span>

        <h2 id="pilihan-awal-judul" className="mt-4 font-serif text-3xl leading-tight text-beri">
          Akun Anda sudah siap
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-redup sm:text-base">
          Mau langsung menyiapkan toko kue sekarang lewat AI Builder, atau lihat halaman utama dulu?
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          <TautanTombol href="/mulai" className="w-full">
            Bikin toko sekarang
            <ArrowRight aria-hidden className="size-4" />
          </TautanTombol>
          <button
            type="button"
            onClick={nanti}
            className="inline-flex min-h-12 w-full items-center justify-center rounded-full border border-garis-tegas bg-putih px-5 text-base font-semibold text-tinta transition-colors hover:border-beri hover:text-beri"
          >
            Bikin toko nanti
          </button>
        </div>
      </div>
    </div>
  );
}
