"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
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

function BarisKue({ kue, onUbah, onBerubah }: { kue: Produk; onUbah: () => void; onBerubah: () => Promise<unknown> }) {
  const { sibuk, galat, jalankan } = useAksi();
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
        <p className="text-redup">
          {kue.aktif ? (kue.cara_jual === "siap" ? `Sudah jadi, ada ${kue.stok}` : "Dibuat setelah dipesan") : "Tidak dijual"}
        </p>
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
                await kirim("PATCH", `/api/produk/${kue.id}`, { aktif: !kue.aktif });
                await onBerubah();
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

  async function selesai() {
    await mutate();
    setDiubah(null);
  }

  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <h1 className="font-serif text-4xl tracking-[-0.015em]">Kue</h1>
        <Tombol onClick={() => setDiubah(BARU)}>
          <Plus aria-hidden className="size-5" />
          Tambah kue
        </Tombol>
      </div>
      <div className="mt-6">
        {error && !data && <Gagal galat={error} onUlang={() => void mutate()} />}
        {!error && !data && <Memuat />}
        {diubah === BARU && (
          <div className="mb-4 rounded-3xl bg-putih p-5">
            <FormulirKue onSelesai={selesai} onBatal={() => setDiubah(null)} />
          </div>
        )}
        {data?.length === 0 && diubah !== BARU && <Kosong>Belum ada kue</Kosong>}
        {data && data.length > 0 && (
          <ul className="space-y-4">
            {data.map((kue) => (
              <li key={kue.id} className="rounded-3xl bg-putih p-5">
                {diubah === kue.id ? (
                  <FormulirKue kue={kue} onSelesai={selesai} onBatal={() => setDiubah(null)} />
                ) : (
                  <BarisKue kue={kue} onUbah={() => setDiubah(kue.id)} onBerubah={() => mutate()} />
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
