"use client";

import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import { LabelPercobaan, LabelStatus } from "@/components/label-status";
import { Isian } from "@/components/ui/isian";
import { Gagal, Kosong, Memuat } from "@/components/ui/keadaan";
import { Tombol } from "@/components/ui/tombol";
import { rupiah, tanggalPanjang, waktuRingkas } from "@/lib/format";
import { api } from "@/lib/klien/api";
import { usePesananLangsung } from "@/lib/klien/use-pesanan-langsung";
import type { PesananRingkas, StatusPesanan, Toko } from "@/lib/tipe";

const KELOMPOK: { nama: string; status: StatusPesanan[]; kosong: string }[] = [
  { nama: "Baru", status: ["menunggu"], kosong: "Belum ada pesanan baru" },
  { nama: "Diterima", status: ["disetujui"], kosong: "Belum ada pesanan yang diterima" },
  { nama: "Selesai", status: ["selesai"], kosong: "Belum ada pesanan selesai" },
  { nama: "Batal", status: ["ditolak", "dibatalkan"], kosong: "Tidak ada pesanan batal" },
];

const JEDA_PERIKSA_MS = 30_000;

function BarisPesanan({ pesanan }: { pesanan: PesananRingkas }) {
  return (
    <li>
      <Link
        href={`/dashboard/pesanan/${pesanan.id}`}
        className="group flex items-start justify-between gap-4 py-5 focus-visible:outline-offset-0"
      >
        <div className="space-y-1">
          <p className="flex flex-wrap items-center gap-2">
            <span className="text-lg font-semibold underline-offset-4 group-hover:underline">
              {pesanan.pelanggan.nama ?? pesanan.kode}
            </span>
            <LabelStatus status={pesanan.status} />
            {pesanan.pelanggan.kanal === "uji" && <LabelPercobaan />}
          </p>
          <p>Diambil {tanggalPanjang(pesanan.tanggal_ambil)}</p>
          <p className="text-redup">
            {pesanan.jumlah_item} kue, masuk {waktuRingkas(pesanan.dibuat_pada)}
          </p>
        </div>
        <p className="shrink-0 text-lg font-semibold tabular-nums">{rupiah(pesanan.total)}</p>
      </Link>
    </li>
  );
}

export default function HalamanPesanan() {
  const [pilihan, setPilihan] = useState(0);
  const [tanggal, setTanggal] = useState("");
  const toko = useSWR("/api/toko-saya", api<Toko>);
  const { data, error, mutate } = useSWR("/api/pesanan", api<PesananRingkas[]>, { refreshInterval: JEDA_PERIKSA_MS });
  usePesananLangsung(toko.data?.id);

  const kelompok = KELOMPOK[pilihan];
  const cocokTanggal = data?.filter((p) => !tanggal || p.tanggal_ambil === tanggal) ?? [];
  const tampil = cocokTanggal.filter((p) => kelompok.status.includes(p.status));

  return (
    <>
      <h1 className="font-serif text-4xl font-medium tracking-[-0.02em]">Pesanan</h1>
      <div className="mt-6 flex gap-1 overflow-x-auto border-b border-garis">
        {KELOMPOK.map(({ nama, status }, i) => {
          const jumlah = cocokTanggal.filter((p) => status.includes(p.status)).length;
          return (
            <button
              key={nama}
              type="button"
              aria-pressed={i === pilihan}
              onClick={() => setPilihan(i)}
              className={`-mb-px min-h-12 shrink-0 border-b-2 px-3 focus-visible:-outline-offset-2 ${
                i === pilihan ? "border-tinta font-semibold" : "border-transparent text-redup hover:text-tinta"
              }`}
            >
              {nama} {jumlah > 0 && <span className="tabular-nums">{jumlah}</span>}
            </button>
          );
        })}
      </div>
      <div className="flex items-end gap-3 py-5">
        <Isian label="Tanggal ambil" type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
        {tanggal && (
          <Tombol ragam="polos" onClick={() => setTanggal("")}>
            Semua tanggal
          </Tombol>
        )}
      </div>

      {error && !data && <Gagal galat={error} onUlang={() => void mutate()} />}
      {!error && !data && <Memuat />}
      {data && tampil.length === 0 && <Kosong>{kelompok.kosong}</Kosong>}
      {tampil.length > 0 && (
        <ul className="divide-y divide-garis border-y border-garis">
          {tampil.map((p) => (
            <BarisPesanan key={p.id} pesanan={p} />
          ))}
        </ul>
      )}
    </>
  );
}
