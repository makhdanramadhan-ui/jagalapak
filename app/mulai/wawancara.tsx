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
import type { Kemajuan, Pendampingan, PesanPendamping, Toko } from "@/lib/tipe";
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
            className={`h-2.5 flex-1 rounded-full transition-colors duration-300 ${
              l.selesai || l.dilewati ? "bg-beri" : l.kunci === kemajuan.berikutnya ? "bg-mentega" : "bg-garis"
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
        <ul className="muncul space-y-1 rounded-2xl bg-pandan-muda px-4 py-3 text-pandan">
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
  const toko = useSWR("/api/toko-saya", api<Toko>);
  const sudahBuka = toko.data?.status === "aktif";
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

  const menu = sudahBuka
    ? { alamat: "/dashboard", teks: "Ke dashboard" }
    : data?.kemajuan.siap_dibuka
      ? { alamat: "/mulai/periksa", teks: "Periksa toko" }
      : { alamat: "/dashboard/kue", teks: "Isi sendiri" };

  return (
    <div className="flex h-dvh flex-col bg-lembut">
      <header className="bg-putih">
        <div className="mx-auto max-w-2xl">
          <div className="flex items-center justify-between px-4 py-2">
            <Merek />
            <TautanTombol ragam="polos" href={menu.alamat}>
              {menu.teks}
            </TautanTombol>
          </div>
          {data && !sudahBuka && <Langkah kemajuan={data.kemajuan} />}
        </div>
      </header>

      <div ref={daftar} aria-live="polite" className="flex-1 overflow-y-auto px-4 py-5">
        <div className="mx-auto max-w-2xl space-y-3">
          {error && !data && <Gagal galat={error} onUlang={() => void mutate()} />}
          {!error && !data && <Memuat />}
          {data?.pesan.map((p) => (
            <Pesan key={p.id} pesan={p} />
          ))}
          {terkirim && <Gelembung milikSaya>{terkirim}</Gelembung>}
          {sibuk && <SedangMengetik />}
        </div>
      </div>

      <div className="bg-putih px-4 py-3">
        <div className="mx-auto max-w-2xl space-y-3">
          <PesanGalat>{galat}</PesanGalat>
          {data && !sibuk && !sudahBuka && (
            <PanelLangkah
              kemajuan={data.kemajuan}
              membahasFoto={membahasFoto}
              onBerubah={() => mutate()}
              onFotoLengkap={() => kirimPesan("Fotonya sudah semua")}
              onQrisTerpasang={() => kirimPesan("Foto QRIS sudah saya pasang")}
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
    </div>
  );
}
