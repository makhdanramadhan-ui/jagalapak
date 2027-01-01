"use client";

import { CheckCircle2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/klien/supabase";

type InfoMasuk = {
  jenis: "google_baru" | "google";
  email: string | null;
};

export function KabarMasuk({ className = "" }: { className?: string }) {
  const [info, setInfo] = useState<InfoMasuk | null>(null);

  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get("masuk");
    if (param !== "google_baru" && param !== "google") return;

    const url = new URL(window.location.href);
    url.searchParams.delete("masuk");
    history.replaceState(null, "", url.pathname + url.search + url.hash);

    let batal = false;
    void supabaseBrowser()
      .auth.getSession()
      .then(({ data }) => {
        if (batal) return;
        setInfo({ jenis: param, email: data.session?.user.email ?? null });
      })
      .catch(() => {
        if (!batal) setInfo({ jenis: param, email: null });
      });

    return () => {
      batal = true;
    };
  }, []);

  if (!info) return null;

  const baru = info.jenis === "google_baru";

  return (
    <div
      role="status"
      className={`muncul flex items-start justify-between gap-3 rounded-3xl bg-putih p-4 shadow-[0_10px_28px_-16px_rgb(59_23_32/0.22)] ${className}`}
    >
      <div className="flex items-start gap-3">
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-2xl bg-lembut text-beri">
          <CheckCircle2 aria-hidden className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="font-semibold text-tinta">
            {baru ? "Berhasil daftar dengan akun Google!" : "Berhasil masuk dengan akun Google"}
          </p>
          <p className="mt-0.5 text-sm leading-relaxed text-redup">
            {baru
              ? `${info.email ? `Terhubung ke ${info.email}. ` : ""}Yuk mulai siapkan toko kue Anda lewat obrolan singkat di bawah.`
              : `Selamat datang kembali${info.email ? `, ${info.email}` : ""}.`}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => setInfo(null)}
        aria-label="Tutup pemberitahuan"
        className="grid size-9 shrink-0 place-items-center rounded-full bg-kertas text-redup transition-colors hover:bg-lembut hover:text-tinta"
      >
        <X aria-hidden className="size-4" />
      </button>
    </div>
  );
}
