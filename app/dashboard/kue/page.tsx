"use client";

import { AlertTriangle, CakeSlice, Check, ChevronDown, Minus, Pencil, Plus, Trash2, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import useSWR from "swr";
import { FotoKue } from "@/components/ui/foto-kue";
import { HargaKue } from "@/components/ui/harga-kue";
import { Gagal, Kosong, Memuat, PesanGalat } from "@/components/ui/keadaan";
import { Tombol } from "@/components/ui/tombol";
import { TombolFoto } from "@/components/ui/tombol-foto";
import { api, GalatPermintaan, kirim, pesanGalat } from "@/lib/klien/api";
import { useAksi } from "@/lib/klien/use-aksi";
import type { Produk } from "@/lib/tipe";
import { FormulirKue } from "./formulir-kue";

const BARU = "baru";

type SaringKue = "semua" | "siap" | "preorder" | "nonaktif";

type OpsiKue = { kunci: SaringKue; teks: string; jumlah: number };

function PemilihKueMobile({
  nilai,
  opsi,
  onPilih,
}: {
  nilai: SaringKue;
  opsi: OpsiKue[];
  onPilih: (kunci: SaringKue) => void;
}) {
  const [terbuka, setTerbuka] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!terbuka) return;
    const klikLuar = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setTerbuka(false);
    };
    const tekanEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTerbuka(false);
    };
    document.addEventListener("mousedown", klikLuar);
    window.addEventListener("keydown", tekanEsc);
    return () => {
      document.removeEventListener("mousedown", klikLuar);
      window.removeEventListener("keydown", tekanEsc);
    };
  }, [terbuka]);

  const aktif = opsi.find((o) => o.kunci === nilai) ?? opsi[0];

  return (
    <div ref={ref} className="mt-5 md:hidden">
      <button
        type="button"
        aria-expanded={terbuka}
        aria-haspopup="listbox"
        aria-label={`Tampilkan kue: ${aktif.teks}`}
        onClick={() => setTerbuka((v) => !v)}
        className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-full px-4 text-left text-sm font-semibold transition-colors ${
          terbuka ? "border-2 border-beri bg-putih text-tinta" : "bg-beri text-white"
        }`}
      >
        <span className="flex items-center gap-2.5">
          <CakeSlice aria-hidden className={`size-4 shrink-0 ${terbuka ? "text-beri" : "text-white"}`} />
          <span>Tampilkan: {aktif.teks}</span>
        </span>
        <span className="flex items-center gap-2">
          {aktif.jumlah > 0 && (
            <span
              className={`inline-grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-xs font-bold tabular-nums ${
                terbuka ? "bg-lembut text-beri" : "bg-white/25 text-white"
              }`}
            >
              {aktif.jumlah}
            </span>
          )}
          <ChevronDown
            aria-hidden
            className={`size-4 shrink-0 transition-transform duration-150 ${
              terbuka ? "rotate-180 text-beri" : "text-white/90"
            }`}
          />
        </span>
      </button>

      {terbuka && (
        <ul
          role="listbox"
          aria-label="Pilih kelompok kue"
          className="muncul mt-2 space-y-1 rounded-3xl border border-garis bg-putih p-2 shadow-[0_14px_30px_-14px_rgb(59_23_32/0.35)]"
        >
          {opsi.map(({ kunci, teks, jumlah }) => {
            const dipilih = kunci === nilai;
            return (
              <li key={kunci} role="option" aria-selected={dipilih}>
                <button
                  type="button"
                  onClick={() => {
                    onPilih(kunci);
                    setTerbuka(false);
                  }}
                  className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl px-4 text-left text-base transition-colors ${
                    dipilih ? "bg-lembut font-semibold text-beri" : "text-tinta hover:bg-kertas"
                  }`}
                >
                  <span>{teks}</span>
                  <span className="flex items-center gap-2.5">
                    {jumlah > 0 && (
                      <span
                        className={`inline-grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-xs font-bold tabular-nums ${
                          dipilih ? "bg-beri text-white" : "bg-lembut text-beri"
                        }`}
                      >
                        {jumlah}
                      </span>
                    )}
                    {dipilih && <Check aria-hidden className="size-4 text-beri" />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function DialogHapusKue({
  kue,
  onTutup,
  onTerhapus,
  onDisembunyikan,
}: {
  kue: Produk | null;
  onTutup: () => void;
  onTerhapus: () => Promise<unknown>;
  onDisembunyikan: (kue: Produk) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const judulId = useId();
  const [sibuk, setSibuk] = useState(false);
  const [adaTransaksi, setAdaTransaksi] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (kue) {
      if (!el.open) el.showModal();
    } else if (el.open) {
      el.close();
    }
  }, [kue]);

  // Fallback light dismiss untuk browser tanpa atribut closedby
  useEffect(() => {
    const el = dialogRef.current;
    if (!el || !kue || "closedBy" in HTMLDialogElement.prototype) return;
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
  }, [kue, sibuk]);

  async function konfirmasiHapus() {
    if (!kue || sibuk) return;
    setSibuk(true);
    setGalat(null);
    try {
      await kirim("DELETE", `/api/produk/${kue.id}?permanen=true`);
      await onTerhapus();
      dialogRef.current?.close();
    } catch (err) {
      if (err instanceof GalatPermintaan && err.status === 409) {
        setAdaTransaksi(true);
      } else {
        setGalat(pesanGalat(err));
      }
    } finally {
      setSibuk(false);
    }
  }

  async function sembunyikanSaja() {
    if (!kue || sibuk) return;
    setSibuk(true);
    setGalat(null);
    try {
      await kirim("PATCH", `/api/produk/${kue.id}`, { aktif: false });
      await onTerhapus();
      onDisembunyikan(kue);
      dialogRef.current?.close();
    } catch (err) {
      setGalat(pesanGalat(err));
    } finally {
      setSibuk(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={judulId}
      {...({ closedby: sibuk ? "none" : "any" } as Record<string, string>)}
      onCancel={(e) => {
        if (sibuk) e.preventDefault();
      }}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = "";
        setAdaTransaksi(false);
        setGalat(null);
        setSibuk(false);
        onTutup();
      }}
      className="muncul m-auto w-[min(calc(100vw-2rem),26.5rem)] rounded-3xl bg-putih p-6 text-tinta shadow-[0_24px_56px_-18px_rgb(59_23_32/0.35)] backdrop:bg-tinta/40 backdrop:backdrop-blur-[2px] sm:p-7"
    >
      {kue && (
        <div>
          <div className="flex items-start justify-between gap-4">
            <span
              className={`inline-flex size-13 items-center justify-center rounded-2xl ${
                adaTransaksi ? "bg-kunyit-muda text-kunyit" : "bg-bahaya-muda text-bahaya"
              }`}
            >
              {adaTransaksi ? (
                <AlertTriangle aria-hidden className="size-6" />
              ) : (
                <Trash2 aria-hidden className="size-6" />
              )}
            </span>
            <button
              type="button"
              disabled={sibuk}
              onClick={() => dialogRef.current?.close()}
              aria-label="Tutup peringatan"
              className="grid size-10 place-items-center rounded-full bg-kertas text-redup transition-colors hover:bg-lembut hover:text-tinta disabled:opacity-50"
            >
              <X aria-hidden className="size-4" />
            </button>
          </div>

          {adaTransaksi ? (
            <>
              <h1 id={judulId} className="mt-4 font-serif text-2xl text-tinta">
                Kue tidak bisa dihapus
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-redup sm:text-base">
                <strong className="font-semibold text-tinta">{kue.nama}</strong> sudah pernah masuk ke riwayat pesanan,
                jadi tidak bisa dihapus agar catatan penjualan dan nota pembeli tetap aman.
              </p>
              <div className="mt-4 rounded-2xl bg-lembut px-4 py-3 text-sm leading-relaxed text-tinta">
                Saran: Matikan saklar <strong className="font-semibold">Dijual</strong> supaya kue ini tidak lagi tampil
                di katalog pembeli.
              </div>
              <PesanGalat>{galat}</PesanGalat>
              <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row">
                <button
                  type="button"
                  autoFocus
                  disabled={sibuk}
                  onClick={() => dialogRef.current?.close()}
                  className="inline-flex min-h-12 flex-1 items-center justify-center rounded-full bg-kertas px-5 text-base font-semibold text-tinta transition-colors hover:bg-lembut disabled:opacity-50"
                >
                  Tutup
                </button>
                {kue.aktif && (
                  <button
                    type="button"
                    disabled={sibuk}
                    onClick={() => void sembunyikanSaja()}
                    className="inline-flex min-h-12 flex-[1.3] items-center justify-center rounded-full bg-beri px-5 text-base font-semibold text-white transition-colors hover:bg-beri-tua disabled:opacity-50"
                  >
                    {sibuk ? "Menyembunyikan..." : "Sembunyikan saja"}
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <h1 id={judulId} className="mt-4 font-serif text-2xl text-tinta">
                Hapus {kue.nama}?
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-redup sm:text-base">
                Kue yang sudah dihapus tidak bisa dikembalikan lagi ke daftar toko Anda.
              </p>
              <div className="mt-4 rounded-2xl bg-kertas px-4 py-3 text-sm leading-relaxed text-tinta">
                Sistem akan memastikan kue ini belum pernah masuk pesanan atau transaksi apa pun sebelum menghapusnya.
              </div>
              <PesanGalat>{galat}</PesanGalat>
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
                  onClick={() => void konfirmasiHapus()}
                  className="inline-flex min-h-12 flex-[1.2] items-center justify-center rounded-full bg-bahaya px-5 text-base font-semibold text-white transition-colors hover:bg-[#931e18] disabled:opacity-50"
                >
                  {sibuk ? "Memeriksa..." : "Ya, hapus kue"}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </dialog>
  );
}

function BarisKue({
  kue,
  onUbah,
  onHapus,
  onBerubah,
  onDisembunyikan,
}: {
  kue: Produk;
  onUbah: () => void;
  onHapus: () => void;
  onBerubah: () => Promise<unknown>;
  onDisembunyikan: (kue: Produk) => void;
}) {
  const { sibuk, galat, jalankan } = useAksi();

  function ubahStok(delta: number) {
    const stokBaru = Math.max(0, kue.stok + delta);
    if (stokBaru === kue.stok) return;
    void jalankan(async () => {
      await kirim("PATCH", `/api/produk/${kue.id}`, { stok: stokBaru });
      await onBerubah();
    });
  }

  return (
    <div className="flex flex-col gap-5 sm:flex-row">
      <FotoKue
        url={kue.foto_url}
        nama={kue.nama}
        sizes="(min-width: 640px) 128px, 100vw"
        className={`aspect-[4/3] w-full shrink-0 rounded-2xl sm:size-36 ${kue.aktif ? "" : "opacity-50"}`}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className={`font-serif text-2xl ${kue.aktif ? "" : "text-redup"}`}>{kue.nama}</h2>
          <HargaKue kue={kue} className={`shrink-0 text-lg font-bold ${kue.aktif ? "text-beri" : "text-redup"}`} />
        </div>

        {kue.aktif && kue.cara_jual === "siap" ? (
          <div className="mt-2 inline-flex items-center gap-3 rounded-full bg-lembut py-1.5 pr-1.5 pl-4">
            <span className="text-sm font-medium text-tinta">
              Stok hari ini
              {!!kue.stok_ditahan && (
                <span className="block text-xs text-redup">{kue.stok_ditahan} ditahan · {kue.stok_tersedia} tersedia</span>
              )}
            </span>
            <button
              type="button"
              aria-label={`Kurangi stok ${kue.nama}`}
              disabled={sibuk || kue.stok <= 0}
              onClick={() => ubahStok(-1)}
              className="grid size-9 place-items-center rounded-full border border-garis-tegas bg-putih text-tinta hover:border-beri hover:text-beri disabled:opacity-40"
            >
              <Minus aria-hidden className="size-4" />
            </button>
            <output aria-label={`Stok ${kue.nama}`} className="min-w-7 text-center text-lg font-bold tabular-nums">
              {kue.stok}
            </output>
            <button
              type="button"
              aria-label={`Tambah stok ${kue.nama}`}
              disabled={sibuk}
              onClick={() => ubahStok(1)}
              className="grid size-9 place-items-center rounded-full bg-beri text-white hover:bg-beri-tua disabled:opacity-40"
            >
              <Plus aria-hidden className="size-4" />
            </button>
          </div>
        ) : (
          <p className="text-redup">{kue.aktif ? "Dibuat setelah dipesan" : "Disembunyikan dari katalog pembeli"}</p>
        )}

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="flex items-center gap-2">
            <Tombol
              ragam="garis"
              onClick={onUbah}
              aria-label={`Ubah ${kue.nama}`}
              className="min-h-11 whitespace-nowrap px-3.5 text-sm sm:min-h-12 sm:px-5 sm:text-base"
            >
              <Pencil aria-hidden className="size-4" />
              Ubah
            </Tombol>
            <TombolFoto
              kue={kue}
              onSelesai={onBerubah}
              className="min-h-11 whitespace-nowrap px-3.5 text-sm sm:min-h-12 sm:px-5 sm:text-base"
            />
            <button
              type="button"
              disabled={sibuk}
              onClick={onHapus}
              aria-label={`Hapus ${kue.nama}`}
              title={`Hapus ${kue.nama}`}
              className="ml-auto inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-kertas text-redup transition-colors duration-150 hover:bg-bahaya-muda hover:text-bahaya disabled:opacity-40 sm:hidden"
            >
              <Trash2 aria-hidden className="size-4.5" />
            </button>
          </div>

          {/* Opsi B: Saklar minimalis langsung di kartu putih (tema beri) + tombol hapus di kanan */}
          <div className="flex items-center justify-between gap-3 border-t border-garis pt-3 sm:ml-auto sm:justify-end sm:border-t-0 sm:pt-0">
            <button
              type="button"
              role="switch"
              aria-checked={kue.aktif}
              aria-label={`Status penjualan ${kue.nama}: ${kue.aktif ? "Dijual" : "Tidak dijual"}`}
              disabled={sibuk}
              onClick={() =>
                void jalankan(async () => {
                  const akanNonaktif = kue.aktif;
                  await kirim("PATCH", `/api/produk/${kue.id}`, { aktif: !kue.aktif });
                  await onBerubah();
                  if (akanNonaktif) onDisembunyikan(kue);
                })
              }
              className="group inline-flex min-h-11 w-full items-center justify-between gap-3 rounded-full py-1 text-sm transition-opacity disabled:opacity-50 sm:w-auto sm:justify-end"
            >
              <span className={kue.aktif ? "font-semibold text-tinta" : "font-medium text-redup"}>
                <span className="sm:hidden">{kue.aktif ? "Tampilkan di katalog" : "Tidak dijual"}</span>
                <span className="hidden sm:inline">{kue.aktif ? "Dijual" : "Tidak dijual"}</span>
              </span>
              <span
                aria-hidden
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors duration-200 ${
                  kue.aktif ? "bg-beri group-hover:bg-beri-tua" : "bg-[#ddd0ce] group-hover:bg-garis-tegas/70"
                }`}
              >
                <span
                  className={`size-5 rounded-full bg-putih shadow-xs transition-transform duration-200 ${
                    kue.aktif ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </span>
            </button>

            <button
              type="button"
              disabled={sibuk}
              onClick={onHapus}
              aria-label={`Hapus ${kue.nama}`}
              title={`Hapus ${kue.nama}`}
              className="hidden size-11 shrink-0 items-center justify-center rounded-full bg-kertas text-redup transition-colors duration-150 hover:bg-bahaya-muda hover:text-bahaya disabled:opacity-40 sm:inline-flex"
            >
              <Trash2 aria-hidden className="size-4.5" />
            </button>
          </div>
        </div>
        <PesanGalat>{galat}</PesanGalat>
      </div>
    </div>
  );
}

export default function HalamanKue() {
  const { data, error, mutate } = useSWR("/api/produk", api<Produk[]>);
  const [diubah, setDiubah] = useState<string | null>(null);
  const [akanDihapus, setAkanDihapus] = useState<Produk | null>(null);
  const [saring, setSaring] = useState<SaringKue>("semua");
  const [baruDisembunyikan, setBaruDisembunyikan] = useState<Produk | null>(null);
  const { sibuk: mengembalikan, galat: galatUndo, jalankan: jalankanUndo } = useAksi();

  async function selesai() {
    await mutate();
    setDiubah(null);
  }

  const semua = data ?? [];
  const jumlahSiap = semua.filter((k) => k.aktif && k.cara_jual === "siap").length;
  const jumlahPreorder = semua.filter((k) => k.aktif && k.cara_jual === "preorder").length;
  const jumlahNonaktif = semua.filter((k) => !k.aktif).length;

  const tampil = semua.filter((k) => {
    if (saring === "siap") return k.aktif && k.cara_jual === "siap";
    if (saring === "preorder") return k.aktif && k.cara_jual === "preorder";
    if (saring === "nonaktif") return !k.aktif;
    return true;
  });

  const filterOpsi: OpsiKue[] = [
    { kunci: "semua", teks: "Semua", jumlah: semua.length },
    { kunci: "siap", teks: "Siap diambil", jumlah: jumlahSiap },
    { kunci: "preorder", teks: "Pre-order", jumlah: jumlahPreorder },
    { kunci: "nonaktif", teks: "Tidak dijual", jumlah: jumlahNonaktif },
  ];

  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <h1 className="font-serif text-4xl tracking-[-0.015em]">Kue</h1>
        <Tombol onClick={() => setDiubah(BARU)}>
          <Plus aria-hidden className="size-5" />
          Tambah kue
        </Tombol>
      </div>

      {data && data.length > 0 && (
        <>
          <PemilihKueMobile nilai={saring} opsi={filterOpsi} onPilih={setSaring} />
          <div
            role="group"
            aria-label="Kelompok kue"
            className="mt-5 hidden max-w-2xl grid-cols-4 gap-1 rounded-full bg-putih p-1 md:grid"
          >
            {filterOpsi.map(({ kunci, teks, jumlah }) => {
              const aktif = saring === kunci;
              return (
                <button
                  key={kunci}
                  type="button"
                  aria-pressed={aktif}
                  onClick={() => setSaring(kunci)}
                  className={`flex min-h-11 items-center justify-center gap-1.5 rounded-full px-3 text-sm transition-colors ${
                    aktif ? "bg-beri font-semibold text-white" : "text-tinta hover:text-beri"
                  }`}
                >
                  <span className="truncate">{teks}</span>
                  {jumlah > 0 && (
                    <span
                      className={`inline-grid h-5 min-w-5 shrink-0 place-items-center rounded-full px-1 text-xs font-bold tabular-nums ${
                        aktif ? "bg-white/20 text-white" : "bg-lembut text-beri"
                      }`}
                    >
                      {jumlah}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}

      <div role="region" aria-label="Pemberitahuan katalog" className="mt-4">
        <div role="status" className="sr-only">
          {baruDisembunyikan ? `${baruDisembunyikan.nama} disembunyikan dari katalog. Tersedia tombol Urungkan.` : ""}
        </div>
        {baruDisembunyikan && (
          <div className="muncul flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-tinta px-4 py-3 text-white">
            <p className="text-sm font-medium">{baruDisembunyikan.nama} disembunyikan dari katalog.</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={mengembalikan}
                onClick={() =>
                  void jalankanUndo(async () => {
                    await kirim("PATCH", `/api/produk/${baruDisembunyikan.id}`, { aktif: true });
                    await mutate();
                    setBaruDisembunyikan(null);
                  })
                }
                className="min-h-10 rounded-full bg-mentega px-4 text-sm font-semibold text-tinta hover:bg-white disabled:opacity-50"
              >
                {mengembalikan ? "Mengembalikan..." : "Urungkan"}
              </button>
              <button
                type="button"
                aria-label="Tutup pemberitahuan"
                onClick={() => setBaruDisembunyikan(null)}
                className="grid size-10 place-items-center rounded-full text-white/80 hover:text-white"
              >
                <X aria-hidden className="size-4" />
              </button>
            </div>
            {galatUndo && (
              <div className="w-full">
                <PesanGalat>{galatUndo}</PesanGalat>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="mt-5">
        {error && !data && <Gagal galat={error} onUlang={() => void mutate()} />}
        {!error && !data && <Memuat />}
        {diubah === BARU && (
          <div className="mb-4 rounded-3xl bg-putih p-5">
            <FormulirKue onSelesai={selesai} onBatal={() => setDiubah(null)} />
          </div>
        )}
        {data && tampil.length === 0 && diubah !== BARU && (
          <Kosong>{saring === "semua" ? "Belum ada kue" : "Tidak ada kue di kelompok ini"}</Kosong>
        )}
        {tampil.length > 0 && (
          <ul className="space-y-4">
            {tampil.map((kue) => (
              <li key={kue.id} className="rounded-3xl bg-putih p-5">
                {diubah === kue.id ? (
                  <FormulirKue kue={kue} onSelesai={selesai} onBatal={() => setDiubah(null)} />
                ) : (
                  <BarisKue
                    kue={kue}
                    onUbah={() => setDiubah(kue.id)}
                    onHapus={() => setAkanDihapus(kue)}
                    onBerubah={() => mutate()}
                    onDisembunyikan={setBaruDisembunyikan}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <DialogHapusKue
        kue={akanDihapus}
        onTutup={() => setAkanDihapus(null)}
        onTerhapus={() => mutate()}
        onDisembunyikan={setBaruDisembunyikan}
      />
    </>
  );
}
