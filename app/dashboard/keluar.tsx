"use client";

import { LogOut, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { PesanGalat } from "@/components/ui/keadaan";
import { keluarPerangkat } from "@/lib/klien/notifikasi";
import { supabaseBrowser } from "@/lib/klien/supabase";
import { useAksi } from "@/lib/klien/use-aksi";

async function keluar() {
  await keluarPerangkat(async () => {
    const { error } = await supabaseBrowser().auth.signOut({ scope: "local" });
    if (error) throw new Error("Belum bisa keluar. Coba lagi.");
  });
  location.replace(location.origin);
}

export function Keluar() {
  const { sibuk, galat, jalankan } = useAksi();
  const [terbuka, setTerbuka] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const judulId = useId();

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (terbuka) {
      if (!el.open) el.showModal();
    } else if (el.open) {
      el.close();
    }
  }, [terbuka]);

  // Fallback light dismiss untuk browser tanpa atribut closedby
  useEffect(() => {
    const el = dialogRef.current;
    if (!el || !terbuka || "closedBy" in HTMLDialogElement.prototype) return;
    const diLuar = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let tekanDiLuar = false;
    const padaTekan = (e: PointerEvent) => {
      tekanDiLuar = diLuar(e);
    };
    const padaLepas = (e: PointerEvent) => {
      if (tekanDiLuar && diLuar(e) && !sibuk) el.close();
    };
    el.addEventListener("pointerdown", padaTekan);
    el.addEventListener("pointerup", padaLepas);
    return () => {
      el.removeEventListener("pointerdown", padaTekan);
      el.removeEventListener("pointerup", padaLepas);
    };
  }, [terbuka, sibuk]);

  return (
    <>
      <button
        type="button"
        disabled={sibuk}
        onClick={() => setTerbuka(true)}
        className="flex min-h-12 w-full items-center gap-3 rounded-full px-4 text-redup transition-colors hover:bg-lembut hover:text-beri disabled:opacity-50"
      >
        <LogOut aria-hidden strokeWidth={1.75} />
        Keluar
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={judulId}
        {...({ closedby: sibuk ? "none" : "any" } as Record<string, string>)}
        onCancel={(e) => {
          if (sibuk) e.preventDefault();
        }}
        onClose={() => {
          if (dialogRef.current) dialogRef.current.returnValue = "";
          setTerbuka(false);
        }}
        className="muncul m-auto w-[min(calc(100vw-2rem),25.5rem)] rounded-3xl bg-putih p-6 text-tinta shadow-[0_24px_56px_-18px_rgb(59_23_32/0.35)] backdrop:bg-tinta/40 backdrop:backdrop-blur-[2px] sm:p-7"
      >
        {terbuka && (
          <div>
            <div className="flex items-start justify-between gap-4">
              <span className="inline-flex size-13 items-center justify-center rounded-2xl bg-lembut text-beri">
                <LogOut aria-hidden className="size-6" />
              </span>
              <button
                type="button"
                disabled={sibuk}
                onClick={() => dialogRef.current?.close()}
                aria-label="Tutup konfirmasi keluar"
                className="grid size-10 place-items-center rounded-full bg-kertas text-redup transition-colors hover:bg-lembut hover:text-tinta disabled:opacity-50"
              >
                <X aria-hidden className="size-4" />
              </button>
            </div>

            <h1 id={judulId} className="mt-4 font-serif text-2xl text-tinta">
              Keluar dari akun?
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-redup sm:text-base">
              Anda perlu masuk lagi untuk mengelola pesanan dan toko. Semua data kue, pesanan, dan pengaturan toko tetap
              tersimpan aman.
            </p>

            <div className="mt-3">
              <PesanGalat>{galat}</PesanGalat>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row">
              <button
                type="button"
                autoFocus
                disabled={sibuk}
                onClick={() => dialogRef.current?.close()}
                className="inline-flex min-h-12 flex-1 items-center justify-center rounded-full bg-kertas px-5 text-base font-semibold text-tinta transition-colors hover:bg-lembut disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={sibuk}
                onClick={() => void jalankan(keluar)}
                className="inline-flex min-h-12 flex-[1.15] items-center justify-center rounded-full bg-beri px-5 text-base font-semibold text-white transition-colors hover:bg-beri-tua disabled:opacity-50"
              >
                {sibuk ? "Sedang keluar…" : "Ya, keluar"}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
