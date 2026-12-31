"use client";

import type { ReactNode } from "react";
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

function Bagian({ id, judul, children }: { id?: string; judul: string; children: ReactNode }) {
  return (
    <section id={id} className="mb-5 scroll-mt-6 rounded-3xl bg-putih p-6">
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
  if (error && !data) return <Gagal galat={error} onUlang={() => void mutate()} />;
  if (!data) return <Memuat baris={5} />;
  const berubah = (toko: Toko) => mutate(toko, { revalidate: false });

  return (
    <div className="max-w-2xl">
      <h1 className="mb-8 font-serif text-4xl tracking-[-0.015em]">{data.nama ?? "Toko saya"}</h1>
      {data.status === "aktif" && data.slug && (
        <div className="mb-8">
          <BagikanToko slug={data.slug} nama={data.nama ?? "Toko kue"} />
        </div>
      )}
      <Bagian judul="Profil">
        <FormulirProfil toko={data} onBerubah={berubah} />
      </Bagian>
      <Bagian id="jadwal" judul="Jadwal">
        <FormulirJadwal toko={data} onBerubah={berubah} />
      </Bagian>
      <Bagian id="bayar" judul="Pembayaran">
        <FormulirBayar toko={data} onBerubah={berubah} />
      </Bagian>
      <Bagian id="antar" judul="Pengantaran">
        <FormulirAntar toko={data} onBerubah={berubah} />
      </Bagian>
      <Bagian judul="Hari libur">
        <DaftarLibur />
      </Bagian>
      <Bagian id="aturan" judul="Aturan">
        <DaftarAturan />
      </Bagian>
      <Bagian judul="Notifikasi">
        <PengaturanPerangkat />
      </Bagian>
      <div className="pt-2">
        <Tombol ragam="garis" onClick={() => void keluar()}>
          Keluar
        </Tombol>
      </div>
    </div>
  );
}
