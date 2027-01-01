"use client";

import { CakeSlice, Check, ChevronDown, Minus, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import useSWR from "swr";
import { FotoKue } from "@/components/ui/foto-kue";
import { Gagal, Kosong, Memuat, PesanGalat } from "@/components/ui/keadaan";
import { Tombol } from "@/components/ui/tombol";
import { TombolFoto } from "@/components/ui/tombol-foto";
import { rupiah } from "@/lib/format";
import { api, kirim } from "@/lib/klien/api";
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

function BarisKue({
  kue,
  onUbah,
  onBerubah,
  onDisembunyikan,
}: {
  kue: Produk;
  onUbah: () => void;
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
          <h2 className="font-serif text-2xl">{kue.nama}</h2>
          <p className="shrink-0 text-lg font-bold text-beri tabular-nums">{rupiah(kue.harga)}</p>
        </div>

        {kue.aktif && kue.cara_jual === "siap" ? (
          <div className="mt-2 inline-flex items-center gap-3 rounded-full bg-lembut py-1.5 pr-1.5 pl-4">
            <span className="text-sm font-medium text-tinta">Stok hari ini</span>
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
          <p className="text-redup">{kue.aktif ? "Dibuat setelah dipesan" : "Tidak dijual"}</p>
        )}

        <div className="mt-4 flex flex-wrap items-start gap-2">
          <Tombol ragam="garis" onClick={onUbah} aria-label={`Ubah ${kue.nama}`}>
            Ubah
          </Tombol>
          <TombolFoto kue={kue} onSelesai={onBerubah} />
          <Tombol
            ragam="polos"
            disabled={sibuk}
            onClick={() =>
              void jalankan(async () => {
                const akanNonaktif = kue.aktif;
                await kirim("PATCH", `/api/produk/${kue.id}`, { aktif: !kue.aktif });
                await onBerubah();
                if (akanNonaktif) onDisembunyikan(kue);
              })
            }
          >
            {kue.aktif ? "Berhenti jual" : "Jual lagi"}
          </Tombol>
        </div>
        <PesanGalat>{galat}</PesanGalat>
      </div>
    </div>
  );
}

export default function HalamanKue() {
  const { data, error, mutate } = useSWR("/api/produk", api<Produk[]>);
  const [diubah, setDiubah] = useState<string | null>(null);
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
                    onBerubah={() => mutate()}
                    onDisembunyikan={setBaruDisembunyikan}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
