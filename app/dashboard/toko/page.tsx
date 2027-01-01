"use client";

import { useEffect, useState, type ReactNode } from "react";
import useSWR from "swr";
import { BagikanToko } from "@/components/bagikan-toko";
import { Gagal, Memuat } from "@/components/ui/keadaan";
import { Tombol } from "@/components/ui/tombol";
import { api } from "@/lib/klien/api";
import { supabaseBrowser } from "@/lib/klien/supabase";
import { matikanNotifikasi } from "@/lib/klien/notifikasi";
import type { Toko } from "@/lib/tipe";
import { PengaturanPerangkat } from "../perangkat";
import { DaftarAturan, DaftarLibur } from "./daftar-isian";
import { FormulirAntar, FormulirBayar, FormulirJadwal, FormulirProfil } from "./formulir-toko";

type TabToko = "profil" | "jadwal" | "libur" | "aturan" | "bayar" | "antar" | "notifikasi";

const TAB: { kunci: TabToko; teks: string }[] = [
  { kunci: "profil", teks: "Profil" },
  { kunci: "jadwal", teks: "Jadwal" },
  { kunci: "libur", teks: "Libur" },
  { kunci: "aturan", teks: "Aturan" },
  { kunci: "bayar", teks: "Pembayaran" },
  { kunci: "antar", teks: "Pengantaran" },
  { kunci: "notifikasi", teks: "Notifikasi" },
];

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

async function keluar() {
  await matikanNotifikasi().catch(() => {});
  await supabaseBrowser().auth.signOut({ scope: "local" });
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  location.assign("/");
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

      <div
        role="tablist"
        aria-label="Bagian pengaturan toko"
        className="mb-6 flex flex-wrap gap-1 rounded-3xl bg-putih p-1"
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
              className={`min-h-11 grow rounded-full px-2 text-sm transition-colors sm:text-base ${
                aktif ? "bg-beri font-semibold text-white" : "text-tinta hover:text-beri"
              }`}
            >
              {teks}
            </button>
          );
        })}
      </div>

      {tab === "profil" && (
        <Bagian judul="Profil & Tampilan">
          <FormulirProfil toko={data} onBerubah={berubah} />
        </Bagian>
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
      <div className="pt-2">
        <Tombol ragam="garis" onClick={() => void keluar()}>
          Keluar
        </Tombol>
      </div>
    </div>
  );
}
