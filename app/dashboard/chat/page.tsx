"use client";

import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import { Gelembung } from "@/components/chat/gelembung";
import { KolomTulis } from "@/components/chat/kolom-tulis";
import { FotoPesan } from "@/components/chat/foto-pesan";
import { TeksBertautan } from "@/components/chat/teks-bertautan";
import { useGulirBawah } from "@/components/chat/use-gulir-bawah";
import { LabelPercobaan } from "@/components/label-status";
import { Gagal, Kosong, Memuat, PesanGalat } from "@/components/ui/keadaan";
import { waktuRingkas } from "@/lib/format";
import { api, kirim } from "@/lib/klien/api";
import { useAksi } from "@/lib/klien/use-aksi";
import type { Percakapan } from "@/lib/tipe";

const ALAMAT = "/api/percakapan";
const JEDA_PERIKSA_MS = 8000;

function namaPelanggan({ pelanggan }: Percakapan): string {
  return pelanggan.nama ?? (pelanggan.kanal === "uji" ? "Percobaan Anda" : `Pembeli ${pelanggan.id.slice(0, 4)}`);
}

function IsiPercakapan({ percakapan, onTutup, onDibalas }: {
  percakapan: Percakapan;
  onTutup: () => void;
  onDibalas: () => Promise<unknown>;
}) {
  const { pelanggan, pesan } = percakapan;
  const { sibuk, galat, jalankan } = useAksi();
  const daftar = useGulirBawah<HTMLDivElement>(pesan.length);
  return (
    <section aria-label={`Chat ${namaPelanggan(percakapan)}`} className="flex h-[calc(100dvh-11rem)] flex-col rounded-3xl bg-lembut md:h-[calc(100dvh-10rem)]">
      <div className="flex items-center gap-1 pb-2">
        <button type="button" aria-label="Semua chat" onClick={onTutup} className="-ml-3 grid size-12 place-items-center lg:hidden">
          <ArrowLeft aria-hidden />
        </button>
        <h2 className="text-lg font-semibold">{namaPelanggan(percakapan)}</h2>
      </div>
      <div ref={daftar} className="flex-1 space-y-3 overflow-y-auto py-4">
        {pesan.map((p) => (
          <Gelembung key={p.id} milikSaya={p.arah === "keluar"} waktu={waktuRingkas(p.dibuat_pada)}>
            <FotoPesan url={p.foto_url} />
            <TeksBertautan>{p.isi}</TeksBertautan>
            {p.status_kirim === "gagal" && <strong className="mt-1 block">Tidak terkirim</strong>}
          </Gelembung>
        ))}
      </div>
      <div className="space-y-3 pt-3">
        <PesanGalat>{galat}</PesanGalat>
        <KolomTulis
          label="Tulis balasan"
          sibuk={sibuk}
          onKirim={(isi) =>
            void jalankan(async () => {
              await kirim("POST", `${ALAMAT}/${pelanggan.id}/balas`, { isi });
              await onDibalas();
            })
          }
        />
      </div>
    </section>
  );
}

export default function HalamanChatPenjual() {
  const { data, error, mutate } = useSWR(ALAMAT, api<Percakapan[]>, { refreshInterval: JEDA_PERIKSA_MS });
  const { mutate: segarkan } = useSWRConfig();
  const [dipilih, setDipilih] = useState<string | null>(null);
  const terbuka = data?.find((p) => p.pelanggan.id === dipilih);

  return (
    <>
      <h1 className={`mb-6 font-serif text-4xl tracking-[-0.015em] ${terbuka ? "max-lg:hidden" : ""}`}>Chat</h1>
      {error && !data && <Gagal galat={error} onUlang={() => void mutate()} />}
      {!error && !data && <Memuat />}
      {data?.length === 0 && <Kosong>Belum ada chat</Kosong>}
      {data && data.length > 0 && (
        <div className="gap-6 lg:grid lg:grid-cols-[19rem_1fr]">
          <ul className={`divide-y divide-garis self-start overflow-hidden rounded-3xl bg-putih ${terbuka ? "max-lg:hidden" : ""}`}>
            {data.map((p) => (
              <li key={p.pelanggan.id}>
                <button
                  type="button"
                  aria-pressed={p.pelanggan.id === dipilih}
                  onClick={() => setDipilih(p.pelanggan.id)}
                  className="w-full space-y-1 px-5 py-4 text-left hover:bg-lembut aria-pressed:bg-lembut"
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{namaPelanggan(p)}</span>
                    <span className="text-sm text-redup tabular-nums">{waktuRingkas(p.pesan.at(-1)!.dibuat_pada)}</span>
                  </span>
                  <span className="block truncate text-redup">{p.pesan.at(-1)!.isi}</span>
                  <span className="flex flex-wrap gap-2">
                    {p.pelanggan.perlu_dibalas && (
                      <span className="rounded-full bg-beri px-2.5 py-1 text-sm font-semibold text-white">Perlu dibalas</span>
                    )}
                    {p.pelanggan.kanal === "uji" && <LabelPercobaan />}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {terbuka && (
            <IsiPercakapan
              key={terbuka.pelanggan.id}
              percakapan={terbuka}
              onTutup={() => setDipilih(null)}
              onDibalas={() => segarkan((kunci) => typeof kunci === "string" && kunci.startsWith(ALAMAT))}
            />
          )}
        </div>
      )}
    </>
  );
}
