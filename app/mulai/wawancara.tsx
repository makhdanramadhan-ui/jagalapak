"use client";

import useSWR from "swr";
import { Gelembung, SedangMengetik } from "@/components/chat/gelembung";
import { KolomTulis } from "@/components/chat/kolom-tulis";
import { GelembungPendamping } from "@/components/chat/pesan-pendamping";
import { useGulirBawah } from "@/components/chat/use-gulir-bawah";
import { Gagal, Memuat, PesanGalat } from "@/components/ui/keadaan";
import { Merek } from "@/components/ui/merek";
import { TautanTombol, Tombol } from "@/components/ui/tombol";
import { metodeBelumLengkap } from "@/lib/agen/rekening";
import { api } from "@/lib/klien/api";
import { useObrolan } from "@/lib/klien/use-obrolan";
import type { Kemajuan, KunciLangkah, Toko } from "@/lib/tipe";
import { PanelLangkah } from "./panel-langkah";

const LABEL_LANGKAH: Record<KunciLangkah, { pendek: string; judul: string; opsional?: boolean }> = {
  nama: { pendek: "Nama", judul: "Nama toko" },
  produk: { pendek: "Kue", judul: "Daftar kue" },
  foto: { pendek: "Foto", judul: "Foto kue", opsional: true },
  jadwal: { pendek: "Jadwal", judul: "Jadwal & kapasitas" },
  bayar: { pendek: "Bayar", judul: "Pembayaran", opsional: true },
  aturan: { pendek: "Aturan", judul: "Aturan toko", opsional: true },
  coba: { pendek: "Coba", judul: "Coba jadi pembeli", opsional: true },
};

function Langkah({ kemajuan }: { kemajuan: Kemajuan }) {
  const jumlah = kemajuan.langkah.length;
  const sekarang = kemajuan.langkah.findIndex((l) => l.kunci === kemajuan.berikutnya);
  const infoAktif = kemajuan.berikutnya ? LABEL_LANGKAH[kemajuan.berikutnya] : null;
  const teks =
    sekarang < 0 || !infoAktif
      ? "Semua langkah selesai"
      : `Langkah ${sekarang + 1} dari ${jumlah} · ${infoAktif.judul}${infoAktif.opsional ? " (opsional)" : ""}`;

  return (
    <div className="px-4 pb-3">
      <p className="mb-2 text-sm font-semibold text-beri">{teks}</p>
      <ol className="grid grid-cols-3 gap-1.5 sm:grid-cols-7">
        {kemajuan.langkah.map((l, i) => {
          const selesai = l.selesai || l.dilewati;
          const aktif = l.kunci === kemajuan.berikutnya;
          const gaya = selesai
            ? "bg-pandan-muda text-pandan"
            : aktif
              ? "bg-beri text-white"
              : "border border-garis bg-kertas text-redup";
          return (
            <li
              key={l.kunci}
              aria-current={aktif ? "step" : undefined}
              className={`flex min-h-8 items-center justify-center rounded-full px-2 text-xs font-semibold transition-colors duration-300 ${gaya}`}
            >
              {i + 1}. {LABEL_LANGKAH[l.kunci].pendek}
              {selesai && " ✓"}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function Wawancara() {
  const { data, error, mutate, terkirim, sibuk, galat, kirimPesan } = useObrolan();
  const toko = useSWR("/api/toko-saya", api<Toko>);
  const sudahBuka = toko.data?.status === "aktif";
  const daftar = useGulirBawah<HTMLDivElement>(`${data?.pesan.length}-${sibuk}-${data?.kemajuan.berikutnya}`);

  const terakhir = data?.pesan.at(-1);
  const langkah = data?.kemajuan.berikutnya;
  const ucapan = data?.pesan.filter((p) => p.dari === "penjual").map((p) => p.isi) ?? [];
  const menungguQris =
    toko.data?.cara_bayar === "di_muka" && !sudahBuka && metodeBelumLengkap(ucapan, toko.data).includes("QRIS");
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
            <GelembungPendamping key={p.id} pesan={p} />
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
              menungguQris={menungguQris}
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
