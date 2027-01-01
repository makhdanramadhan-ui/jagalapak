"use client";

import { AlertTriangle, CheckCircle2, ShieldCheck, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { PesanGalat } from "@/components/ui/keadaan";
import { api, kirim, pesanGalat } from "@/lib/klien/api";
import { matikanNotifikasi } from "@/lib/klien/notifikasi";
import { supabaseBrowser } from "@/lib/klien/supabase";

type StatusHapus = {
  pakai_google: boolean;
  email: string | null;
  terverifikasi: boolean;
  pesanan_aktif: number;
  refund_tertunda: number;
};

function LogoGoogle() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-5 shrink-0">
      <path
        fill="#4285F4"
        d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.5 5.5 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8l4-3.1z"
      />
      <path
        fill="#EA4335"
        d="M12 4.7c1.8 0 3.3.6 4.6 1.8L20 3.1A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-5 6.7-5z"
      />
    </svg>
  );
}

export function HapusToko({ namaToko }: { namaToko: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const judulId = useId();
  const [terbuka, setTerbuka] = useState(false);
  const [memuat, setMemuat] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [status, setStatus] = useState<StatusHapus | null>(null);
  const [galat, setGalat] = useState<string | null>(null);

  const muatStatus = useCallback(async (galatAwal?: string | null) => {
    setMemuat(true);
    setGalat(galatAwal ?? null);
    try {
      const hasil = await api<StatusHapus>("/api/toko-saya/hapus", { cache: "no-store" });
      setStatus(hasil);
    } catch (err) {
      setGalat(pesanGalat(err));
    } finally {
      setMemuat(false);
    }
  }, []);

  // Buka popup otomatis setelah kembali dari verifikasi Google
  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get("hapus");
    if (param !== "terverifikasi" && param !== "gagal") return;
    const url = new URL(window.location.href);
    url.searchParams.delete("hapus");
    history.replaceState(null, "", url.pathname + url.search + url.hash);
    let batal = false;
    void (async () => {
      try {
        const hasil = await api<StatusHapus>("/api/toko-saya/hapus", { cache: "no-store" });
        if (batal) return;
        setStatus(hasil);
        setGalat(param === "gagal" ? "Verifikasi Google belum selesai. Silakan coba lagi." : null);
        setTerbuka(true);
      } catch (err) {
        if (batal) return;
        setGalat(pesanGalat(err));
        setTerbuka(true);
      }
    })();
    return () => {
      batal = true;
    };
  }, []);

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

  function bukaDialog() {
    setTerbuka(true);
    void muatStatus();
  }

  async function verifikasiGoogle() {
    if (sibuk) return;
    setSibuk(true);
    setGalat(null);
    try {
      const queryParams: Record<string, string> = { prompt: "select_account" };
      if (status?.email) queryParams.login_hint = status.email;
      const { error } = await supabaseBrowser().auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${location.origin}/api/masuk/google?aksi=verif_hapus`,
          queryParams,
        },
      });
      if (error) throw new Error("Belum bisa membuka verifikasi Google. Coba lagi sebentar lagi.");
    } catch (err) {
      setGalat(pesanGalat(err));
      setSibuk(false);
    }
  }

  async function hapusPermanen() {
    if (sibuk) return;
    setSibuk(true);
    setGalat(null);
    try {
      await matikanNotifikasi().catch(() => {});
      await kirim("DELETE", "/api/toko-saya/hapus");
      await supabaseBrowser()
        .auth.signOut({ scope: "local" })
        .catch(() => {});
      location.assign(location.origin);
    } catch (err) {
      setGalat(pesanGalat(err));
      setSibuk(false);
    }
  }

  const terhalang = Boolean(status && (status.pesanan_aktif > 0 || status.refund_tertunda > 0));
  const perluVerifGoogle = Boolean(status && status.pakai_google && !status.terverifikasi);

  return (
    <>
      <section className="mt-6 rounded-3xl bg-putih p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-serif text-2xl text-tinta">Hapus akun &amp; toko</h2>
            <p className="mt-1 max-w-[52ch] text-sm leading-relaxed text-redup">
              Menghapus seluruh data toko, daftar kue, dan akun penjual Anda secara permanen. Hanya bisa dilakukan jika
              tidak ada pesanan aktif.
            </p>
          </div>
          <button
            type="button"
            onClick={bukaDialog}
            className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-bahaya-muda px-5 text-sm font-semibold text-bahaya transition-colors duration-150 hover:bg-bahaya hover:text-white active:scale-[0.98]"
          >
            <Trash2 aria-hidden className="size-4" />
            Hapus akun &amp; toko
          </button>
        </div>
      </section>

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
          setGalat(null);
        }}
        className="muncul m-auto w-[min(calc(100vw-2rem),27rem)] rounded-3xl bg-putih p-6 text-tinta shadow-[0_24px_56px_-18px_rgb(59_23_32/0.35)] backdrop:bg-tinta/40 backdrop:backdrop-blur-[2px] sm:p-7"
      >
        {terbuka && (
          <div>
            <div className="flex items-start justify-between gap-4">
              <span
                className={`inline-flex size-13 items-center justify-center rounded-2xl ${
                  terhalang
                    ? "bg-kunyit-muda text-kunyit"
                    : perluVerifGoogle
                      ? "bg-lembut text-beri"
                      : "bg-bahaya-muda text-bahaya"
                }`}
              >
                {terhalang ? (
                  <AlertTriangle aria-hidden className="size-6" />
                ) : perluVerifGoogle ? (
                  <ShieldCheck aria-hidden className="size-6" />
                ) : (
                  <Trash2 aria-hidden className="size-6" />
                )}
              </span>
              <button
                type="button"
                disabled={sibuk}
                onClick={() => dialogRef.current?.close()}
                aria-label="Tutup dialog hapus akun"
                className="grid size-10 place-items-center rounded-full bg-kertas text-redup transition-colors hover:bg-lembut hover:text-tinta disabled:opacity-50"
              >
                <X aria-hidden className="size-4" />
              </button>
            </div>

            {memuat && !status ? (
              <div className="py-6">
                <h1 id={judulId} className="font-serif text-2xl text-tinta">
                  Memeriksa akun toko…
                </h1>
                <p className="mt-2 text-sm text-redup">Sebentar, kami sedang memastikan tidak ada pesanan berjalan.</p>
              </div>
            ) : terhalang && status ? (
              <>
                <h1 id={judulId} className="mt-4 font-serif text-2xl text-tinta">
                  Toko belum bisa dihapus
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-redup sm:text-base">
                  Masih ada{" "}
                  {status.pesanan_aktif > 0 && (
                    <strong className="font-semibold text-tinta">{status.pesanan_aktif} pesanan aktif</strong>
                  )}
                  {status.pesanan_aktif > 0 && status.refund_tertunda > 0 && " dan "}
                  {status.refund_tertunda > 0 && (
                    <strong className="font-semibold text-tinta">{status.refund_tertunda} pengembalian dana</strong>
                  )}{" "}
                  yang belum selesai. Selesaikan semuanya terlebih dahulu agar pembeli tidak dirugikan.
                </p>
                <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    autoFocus
                    onClick={() => dialogRef.current?.close()}
                    className="inline-flex min-h-12 flex-1 items-center justify-center rounded-full bg-kertas px-5 text-base font-semibold text-tinta transition-colors hover:bg-lembut"
                  >
                    Tutup
                  </button>
                  <Link
                    href="/dashboard"
                    onClick={() => dialogRef.current?.close()}
                    className="inline-flex min-h-12 flex-[1.2] items-center justify-center rounded-full bg-beri px-5 text-base font-semibold text-white transition-colors hover:bg-beri-tua"
                  >
                    Lihat pesanan
                  </Link>
                </div>
              </>
            ) : perluVerifGoogle && status ? (
              <>
                <h1 id={judulId} className="mt-4 font-serif text-2xl text-tinta">
                  Verifikasi dengan Google dulu
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-redup sm:text-base">
                  Karena akun Anda masuk lewat Google, konfirmasi ulang identitas lewat Google terlebih dahulu sebelum
                  menghapus <strong className="font-semibold text-tinta">{namaToko}</strong> secara permanen.
                </p>
                {status.email && (
                  <p className="mt-4 rounded-2xl bg-kertas px-4 py-3 text-sm text-tinta">
                    Akun Google: <strong className="font-semibold">{status.email}</strong>
                  </p>
                )}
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
                    onClick={() => void verifikasiGoogle()}
                    className="inline-flex min-h-12 flex-[1.5] items-center justify-center gap-2.5 rounded-full border border-garis-tegas bg-putih px-5 text-sm font-semibold text-tinta transition-colors hover:border-beri hover:text-beri disabled:opacity-50 sm:text-base"
                  >
                    <LogoGoogle />
                    {sibuk ? "Membuka Google…" : "Verifikasi Google"}
                  </button>
                </div>
              </>
            ) : (
              <>
                <h1 id={judulId} className="mt-4 font-serif text-2xl text-tinta">
                  Hapus {namaToko} permanen?
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-redup sm:text-base">
                  Semua daftar kue, foto, catatan pesanan, dan akun penjual Anda akan dihapus permanen dan tidak bisa
                  dikembalikan.
                </p>

                {status?.pakai_google ? (
                  <div className="mt-4 flex items-center gap-2.5 rounded-2xl bg-lembut px-4 py-3 text-sm text-tinta">
                    <CheckCircle2 aria-hidden className="size-4.5 shrink-0 text-beri" />
                    <span className="truncate">
                      Akun Google terverifikasi{status.email ? ` · ${status.email}` : ""}
                    </span>
                  </div>
                ) : (
                  <div className="mt-4 rounded-2xl bg-kertas px-4 py-3 text-sm text-redup">
                    Akun demo (email &amp; sandi) dapat langsung dihapus tanpa verifikasi Google.
                  </div>
                )}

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
                    disabled={sibuk || !status}
                    onClick={() => void hapusPermanen()}
                    className="inline-flex min-h-12 flex-[1.3] items-center justify-center rounded-full bg-bahaya px-5 text-base font-semibold text-white transition-colors hover:bg-[#931e18] disabled:opacity-50"
                  >
                    {sibuk ? "Menghapus akun…" : "Ya, hapus permanen"}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </dialog>
    </>
  );
}
