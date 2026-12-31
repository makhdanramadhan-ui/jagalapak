"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import useSWR from "swr";
import { Gelembung, SedangMengetik } from "@/components/chat/gelembung";
import { KolomTulis } from "@/components/chat/kolom-tulis";
import { useGulirBawah } from "@/components/chat/use-gulir-bawah";
import { Gagal, Memuat, PesanGalat } from "@/components/ui/keadaan";
import { Merek } from "@/components/ui/merek";
import { TautanTombol, Tombol } from "@/components/ui/tombol";
import { jam } from "@/lib/format";
import { api, kirim } from "@/lib/klien/api";
import { useAksi } from "@/lib/klien/use-aksi";
import type { Kemajuan, Pendampingan, PesanPendamping } from "@/lib/tipe";
import { PanelLangkah } from "./panel-langkah";

const ALAMAT = "/api/pendamping";

function Langkah({ kemajuan }: { kemajuan: Kemajuan }) {
  const jumlah = kemajuan.langkah.length;
  const sekarang = kemajuan.langkah.findIndex((l) => l.kunci === kemajuan.berikutnya);
  const teks = sekarang < 0 ? "Semua langkah selesai" : `Langkah ${sekarang + 1} dari ${jumlah}`;
  return (
    <div className="px-4 pb-3">
      <p className="mb-2 font-medium">{teks}</p>
      <div aria-hidden className="flex gap-1.5">
        {kemajuan.langkah.map((l) => (
          <span
            key={l.kunci}
            className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${
              l.selesai || l.dilewati ? "bg-pandan" : l.kunci === kemajuan.berikutnya ? "bg-tinta" : "bg-garis"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

function Pesan({ pesan }: { pesan: PesanPendamping }) {
  return (
    <div className="space-y-2">
      {pesan.tersimpan.length > 0 && (
        <ul className="muncul space-y-1 rounded-xl bg-pandan-muda px-4 py-3 text-pandan">
          {pesan.tersimpan.map((isi) => (
            <li key={isi} className="flex gap-2 font-medium">
              <Check aria-hidden className="mt-0.5 size-5 shrink-0" />
              Tersimpan: {isi}
            </li>
          ))}
        </ul>
      )}
      <Gelembung milikSaya={pesan.dari === "penjual"} waktu={jam(pesan.dibuat_pada)}>
        {pesan.isi}
      </Gelembung>
    </div>
  );
}

export function Wawancara() {
  const { data, error, mutate } = useSWR(ALAMAT, api<Pendampingan>);
  const [terkirim, setTerkirim] = useState<string | null>(null);
  const { sibuk, galat, jalankan } = useAksi();
  const daftar = useGulirBawah<HTMLDivElement>(`${data?.pesan.length}-${sibuk}-${data?.kemajuan.berikutnya}`);

  function kirimPesan(pesan: string) {
    setTerkirim(pesan);
    void jalankan(async () => {
      try {
        await mutate(await kirim<Pendampingan>("POST", ALAMAT, { pesan }), { revalidate: false });
      } finally {
        setTerkirim(null);
      }
    });
  }

  const terakhir = data?.pesan.at(-1);
  const langkah = data?.kemajuan.berikutnya;
  const membahasFoto = langkah === "foto" && /foto/i.test(terakhir?.isi ?? "");
  const pilihan = sibuk || langkah === null ? [] : (terakhir?.pilihan ?? []);

  return (
    <div className="mx-auto flex h-dvh max-w-2xl flex-col sm:border-x sm:border-garis">
      <header className="border-b border-garis">
        <div className="flex items-center justify-between py-2 pr-1 pl-4">
          <Merek />
          <TautanTombol ragam="polos" href={data?.kemajuan.siap_dibuka ? "/mulai/periksa" : "/dashboard/kue"}>
            {data?.kemajuan.siap_dibuka ? "Periksa toko" : "Isi sendiri"}
          </TautanTombol>
        </div>
        {data && <Langkah kemajuan={data.kemajuan} />}
      </header>

      <div ref={daftar} aria-live="polite" className="flex-1 space-y-3 overflow-y-auto px-4 py-5">
        {error && !data && <Gagal galat={error} onUlang={() => void mutate()} />}
        {!error && !data && <Memuat />}
        {data?.pesan.map((p) => (
          <Pesan key={p.id} pesan={p} />
        ))}
        {terkirim && <Gelembung milikSaya>{terkirim}</Gelembung>}
        {sibuk && <SedangMengetik />}
      </div>

      <div className="space-y-3 border-t border-garis bg-kertas px-4 py-3">
        <PesanGalat>{galat}</PesanGalat>
        {data && !sibuk && (
          <PanelLangkah
            kemajuan={data.kemajuan}
            membahasFoto={membahasFoto}
            onBerubah={() => mutate()}
            onFotoLengkap={() => kirimPesan("Fotonya sudah semua")}
          />
        )}
        {pilihan.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {pilihan
              .filter((p) => !(membahasFoto && /tambah(kan)? foto/i.test(p)))
              .map((p) => (
                <Tombol key={p} ragam="garis" onClick={() => kirimPesan(p)}>
                  {p}
                </Tombol>
              ))}
          </div>
        )}
        {data && <KolomTulis label="Tulis jawaban" sibuk={sibuk} onKirim={kirimPesan} />}
      </div>
    </div>
  );
}
