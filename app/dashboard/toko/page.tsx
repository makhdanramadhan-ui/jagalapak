"use client";

import { Check, ChevronDown, Store } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import useSWR from "swr";
import { BagikanToko } from "@/components/bagikan-toko";
import { Gagal, Memuat } from "@/components/ui/keadaan";
import { api } from "@/lib/klien/api";
import { Keluar } from "../keluar";
import type { Toko } from "@/lib/tipe";
import { PengaturanPerangkat } from "../perangkat";
import { DaftarAturan, DaftarLibur } from "./daftar-isian";
import { FormulirAntar, FormulirBayar, FormulirJadwal, FormulirProfil } from "./formulir-toko";
import { HapusToko } from "./hapus-toko";

type TabToko = "profil" | "jadwal" | "libur" | "aturan" | "bayar" | "antar" | "notifikasi";

const TAB: { kunci: TabToko; teks: string; keterangan: string }[] = [
  { kunci: "profil", teks: "Profil", keterangan: "Nama, deskripsi, alamat & warna toko" },
  { kunci: "jadwal", teks: "Jadwal", keterangan: "Batas pesan & kapasitas harian" },
  { kunci: "libur", teks: "Libur", keterangan: "Tanggal tutup sementara" },
  { kunci: "aturan", teks: "Aturan", keterangan: "DP, bahan, & info penting" },
  { kunci: "bayar", teks: "Pembayaran", keterangan: "QRIS, transfer, atau bayar saat ambil" },
  { kunci: "antar", teks: "Pengantaran", keterangan: "Ambil di toko, antar, & ongkir" },
  { kunci: "notifikasi", teks: "Notifikasi", keterangan: "Kabar pesanan masuk di HP" },
];

function PemilihBagianMobile({
  nilai,
  onPilih,
}: {
  nilai: TabToko;
  onPilih: (kunci: TabToko) => void;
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

  const aktif = TAB.find((t) => t.kunci === nilai) ?? TAB[0];

  return (
    <div ref={ref} className="mb-6 md:hidden">
      <button
        type="button"
        aria-expanded={terbuka}
        aria-haspopup="listbox"
        aria-label={`Bagian pengaturan toko: ${aktif.teks}`}
        onClick={() => setTerbuka((v) => !v)}
        className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-full px-4 text-left text-sm font-semibold transition-colors ${
          terbuka ? "border-2 border-beri bg-putih text-tinta" : "bg-beri text-white"
        }`}
      >
        <span className="flex items-center gap-2.5">
          <Store aria-hidden className={`size-4 shrink-0 ${terbuka ? "text-beri" : "text-white"}`} />
          <span>Bagian: {aktif.teks}</span>
        </span>
        <ChevronDown
          aria-hidden
          className={`size-4 shrink-0 transition-transform duration-150 ${
            terbuka ? "rotate-180 text-beri" : "text-white/90"
          }`}
        />
      </button>

      {terbuka && (
        <ul
          role="listbox"
          aria-label="Pilih bagian pengaturan toko"
          className="muncul mt-2 space-y-1 rounded-3xl border border-garis bg-putih p-2 shadow-[0_14px_30px_-14px_rgb(59_23_32/0.35)]"
        >
          {TAB.map(({ kunci, teks, keterangan }) => {
            const dipilih = kunci === nilai;
            return (
              <li key={kunci} role="option" aria-selected={dipilih}>
                <button
                  type="button"
                  onClick={() => {
                    onPilih(kunci);
                    setTerbuka(false);
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left transition-colors ${
                    dipilih ? "bg-lembut" : "hover:bg-kertas"
                  }`}
                >
                  <div>
                    <span className={`block text-base ${dipilih ? "font-semibold text-beri" : "font-medium text-tinta"}`}>
                      {teks}
                    </span>
                    <span className="block text-xs text-redup">{keterangan}</span>
                  </div>
                  {dipilih && <Check aria-hidden className="size-4 shrink-0 text-beri" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function tabDariHash(hash: string): TabToko | null {
  const bersih = hash.replace(/^#/, "");
  return TAB.some((t) => t.kunci === bersih) ? (bersih as TabToko) : null;
}

function Bagian({ judul, children }: { judul: string; children: ReactNode }) {
  return (
    <section className="mb-5 rounded-3xl bg-putih p-6">
      <h2 className="mb-6 font-serif text-2xl text-beri">{judul}</h2>
      {children}
    </section>
  );
}

export default function HalamanToko() {
  const { data, error, mutate } = useSWR("/api/toko-saya", api<Toko>);
  const [tab, setTab] = useState<TabToko>("profil");

  useEffect(() => {
    const sinkron = () => {
      const dariHash = tabDariHash(location.hash);
      if (dariHash) setTab(dariHash);
    };
    sinkron();
    window.addEventListener("hashchange", sinkron);
    return () => window.removeEventListener("hashchange", sinkron);
  }, []);

  if (error && !data) return <Gagal galat={error} onUlang={() => void mutate()} />;
  if (!data) return <Memuat baris={5} />;
  const berubah = (toko: Toko) => mutate(toko, { revalidate: false });

  function pilihTab(kunci: TabToko) {
    setTab(kunci);
    history.replaceState(null, "", `#${kunci}`);
  }

  return (
    <div className="max-w-4xl">
      <h1 className="mb-6 font-serif text-4xl tracking-[-0.015em]">{data.nama ?? "Toko saya"}</h1>
      {data.status === "aktif" && data.slug && (
        <div className="mb-6">
          <BagikanToko slug={data.slug} nama={data.nama ?? "Toko kue"} />
        </div>
      )}

      <PemilihBagianMobile nilai={tab} onPilih={pilihTab} />

      <div
        role="tablist"
        aria-label="Bagian pengaturan toko"
        className="mb-6 hidden flex-wrap gap-1 rounded-full bg-putih p-1 md:flex"
      >
        {TAB.map(({ kunci, teks }) => {
          const aktif = tab === kunci;
          return (
            <button
              key={kunci}
              type="button"
              role="tab"
              aria-selected={aktif}
              onClick={() => pilihTab(kunci)}
              className={`min-h-11 grow rounded-full px-3 text-sm transition-colors lg:text-base ${
                aktif ? "bg-beri font-semibold text-white" : "text-tinta hover:text-beri"
              }`}
            >
              {teks}
            </button>
          );
        })}
      </div>

      {tab === "profil" && (
        <>
          <Bagian judul="Profil & Tampilan">
            <FormulirProfil toko={data} onBerubah={berubah} />
          </Bagian>
          <HapusToko namaToko={data.nama ?? "toko Anda"} />
        </>
      )}
      {tab === "jadwal" && (
        <div className="max-w-2xl">
          <Bagian judul="Jadwal">
            <FormulirJadwal toko={data} onBerubah={berubah} />
          </Bagian>
        </div>
      )}
      {tab === "libur" && (
        <div className="max-w-2xl">
          <Bagian judul="Hari libur">
            <DaftarLibur />
          </Bagian>
        </div>
      )}
      {tab === "aturan" && (
        <div className="max-w-2xl">
          <Bagian judul="Aturan">
            <DaftarAturan />
          </Bagian>
        </div>
      )}

      {tab === "bayar" && (
        <Bagian judul="Pembayaran">
          <FormulirBayar toko={data} onBerubah={berubah} />
        </Bagian>
      )}
      {tab === "antar" && (
        <Bagian judul="Pengantaran">
          <FormulirAntar toko={data} onBerubah={berubah} />
        </Bagian>
      )}
      {tab === "notifikasi" && (
        <Bagian judul="Notifikasi">
          <PengaturanPerangkat />
        </Bagian>
      )}
      <div className="pt-2 md:hidden">
        <Keluar />
      </div>
    </div>
  );
}
