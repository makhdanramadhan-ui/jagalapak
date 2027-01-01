"use client";

import { useRef, useState } from "react";
import useSWR from "swr";
import { FotoPesan } from "@/components/chat/foto-pesan";
import { Gelembung, SedangMengetik } from "@/components/chat/gelembung";
import { KolomTulis } from "@/components/chat/kolom-tulis";
import { TeksBertautan } from "@/components/chat/teks-bertautan";
import { useGulirBawah } from "@/components/chat/use-gulir-bawah";
import { PesanGalat } from "@/components/ui/keadaan";
import { Tombol } from "@/components/ui/tombol";
import { jam } from "@/lib/format";
import { api, kirim, pesanGalat } from "@/lib/klien/api";
import { kirimFotoChat } from "@/lib/klien/foto";
import type { Pesan } from "@/lib/tipe";

const JEDA_PERIKSA_MS = 4000;
const ISI_FOTO = "Mengirim foto";

type Tertunda = { id: number; isi: string; dasar: number };

export type IsiObrolan = {
  slug: string;
  nama: string;
  terimaFoto: boolean;
  saran: string[];
  awal?: string;
};

function belumTercatat(tertunda: Tertunda[], pesan: Pesan[]): Tertunda[] {
  return tertunda.filter(({ isi, dasar }) => !pesan.slice(dasar).some((p) => p.arah === "masuk" && p.isi === isi));
}

export function ObrolanPembeli({ slug, nama, terimaFoto, saran, awal = "" }: IsiObrolan) {
  const alamat = `/api/toko/${slug}/chat`;
  const { data: pesan = [], isLoading, mutate } = useSWR(alamat, api<Pesan[]>, { refreshInterval: JEDA_PERIKSA_MS });
  const [tertunda, setTertunda] = useState<Tertunda[]>([]);
  const nomor = useRef(0);
  const [berjalan, setBerjalan] = useState(0);
  const [galat, setGalat] = useState<string | null>(null);

  const menunggu = belumTercatat(tertunda, pesan);
  const mengetik = berjalan > 0 && (menunggu.length > 0 || pesan.at(-1)?.arah === "masuk");
  const daftar = useGulirBawah<HTMLDivElement>(`${pesan.length}-${menunggu.length}-${mengetik}`);

  async function kirimLewat(isi: string, lewat: () => Promise<unknown>) {
    nomor.current += 1;
    const baru = { id: nomor.current, isi, dasar: pesan.length };
    setTertunda([...menunggu, baru]);
    setBerjalan((n) => n + 1);
    setGalat(null);
    try {
      await lewat();
      await mutate();
    } catch (g) {
      setGalat(pesanGalat(g));
      setTertunda((lama) => lama.filter((t) => t.id !== baru.id));
    } finally {
      setBerjalan((n) => n - 1);
    }
  }

  const kirimPesan = (isi: string) => kirimLewat(isi, () => kirim("POST", alamat, { pesan: isi }));

  return (
    <>
      <div ref={daftar} aria-live="polite" className="flex-1 overflow-y-auto px-4 py-5">
        <div className="mx-auto max-w-2xl space-y-3">
          <Gelembung milikSaya={false}>{`Halo Kak! Saya asisten AI ${nama}. Mau pesan kue apa?`}</Gelembung>
          {pesan.map((p) => (
            <Gelembung key={p.id} milikSaya={p.arah === "masuk"} waktu={jam(p.dibuat_pada)}>
              <FotoPesan url={p.foto_url} />
              <TeksBertautan>{p.isi}</TeksBertautan>
            </Gelembung>
          ))}
          {menunggu.map((p) => (
            <Gelembung key={p.id} milikSaya>
              {p.isi}
            </Gelembung>
          ))}
          {mengetik && <SedangMengetik />}
        </div>
      </div>

      <div className="bg-putih px-4 py-3">
        <div className="mx-auto max-w-2xl space-y-3">
          <PesanGalat>{galat}</PesanGalat>
          {!isLoading && pesan.length === 0 && menunggu.length === 0 && !awal && (
            <div className="flex flex-wrap gap-2">
              {saran.map((s) => (
                <Tombol key={s} ragam="garis" onClick={() => void kirimPesan(s)}>
                  {s}
                </Tombol>
              ))}
            </div>
          )}
          <KolomTulis
            awal={awal}
            onKirim={(isi) => void kirimPesan(isi)}
            onFoto={terimaFoto ? (foto) => void kirimLewat(ISI_FOTO, () => kirimFotoChat(slug, foto)) : undefined}
          />
        </div>
      </div>
    </>
  );
}
