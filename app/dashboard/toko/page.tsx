"use client";

import type { ReactNode } from "react";
import useSWR from "swr";
import { BagikanToko } from "@/components/bagikan-toko";
import { Gagal, Memuat } from "@/components/ui/keadaan";
import { Tombol } from "@/components/ui/tombol";
import { api } from "@/lib/klien/api";
import { supabaseBrowser } from "@/lib/klien/supabase";
import type { Toko } from "@/lib/tipe";
import { DaftarAturan, DaftarLibur } from "./daftar-isian";
import { FormulirJadwal, FormulirProfil } from "./formulir-toko";

function Bagian({ id, judul, children }: { id?: string; judul: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6 border-t border-garis py-10">
      <h2 className="mb-6 font-serif text-2xl font-medium">{judul}</h2>
      {children}
    </section>
  );
}

async function keluar() {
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
    <div className="max-w-xl">
      <h1 className="mb-8 font-serif text-4xl font-medium tracking-[-0.02em]">{data.nama ?? "Toko saya"}</h1>
      {data.status === "aktif" && data.slug && (
        <div className="mb-10">
          <BagikanToko slug={data.slug} nama={data.nama ?? "Toko kue"} />
        </div>
      )}
      <Bagian judul="Profil">
        <FormulirProfil toko={data} onBerubah={berubah} />
      </Bagian>
      <Bagian id="jadwal" judul="Jadwal">
        <FormulirJadwal toko={data} onBerubah={berubah} />
      </Bagian>
      <Bagian judul="Hari libur">
        <DaftarLibur />
      </Bagian>
      <Bagian id="aturan" judul="Aturan">
        <DaftarAturan />
      </Bagian>
      <div className="border-t border-garis pt-8">
        <Tombol ragam="garis" onClick={() => void keluar()}>
          Keluar
        </Tombol>
      </div>
    </div>
  );
}
