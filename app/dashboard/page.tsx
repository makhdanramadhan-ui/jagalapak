"use client";

import { CalendarDays } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import { LabelBayar, LabelPercobaan, LabelStatus } from "@/components/label-status";
import { Isian } from "@/components/ui/isian";
import { Gagal, Kosong, Memuat } from "@/components/ui/keadaan";
import { TautanTombol, Tombol } from "@/components/ui/tombol";
import { rupiah, tanggalPanjang, tulisJam, waktuRingkas } from "@/lib/format";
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

function LembarTanggal({ tanggal }: { tanggal: string }) {
  const bagian = (opsi: Intl.DateTimeFormatOptions) =>
    new Date(tanggal).toLocaleDateString("id-ID", { ...opsi, timeZone: "UTC" });
  return (
    <time dateTime={tanggal} aria-label={tanggalPanjang(tanggal)} className="w-16 shrink-0 overflow-hidden rounded-2xl bg-lembut text-center">
      <span className="block bg-beri py-0.5 text-sm font-semibold text-white">{bagian({ month: "short" })}</span>
      <span className="block pt-1 text-2xl leading-none font-bold">{bagian({ day: "numeric" })}</span>
      <span className="block pb-1.5 text-sm text-redup">{bagian({ weekday: "short" })}</span>
    </time>
  );
}

function BarisPesanan({ pesanan, bayarDiMuka }: { pesanan: PesananRingkas; bayarDiMuka: boolean }) {
  return (
    <li>
      <Link
        href={`/dashboard/pesanan/${pesanan.id}`}
        className="flex items-center gap-4 rounded-3xl bg-putih p-4 transition-shadow duration-200 hover:shadow-[0_10px_24px_-14px_rgb(59_23_32/0.45)]"
      >
        <LembarTanggal tanggal={pesanan.tanggal_ambil} />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-lg font-semibold">{pesanan.pelanggan.nama ?? pesanan.kode}</span>
            <LabelStatus status={pesanan.status} />
            {bayarDiMuka && pesanan.status === "menunggu" && <LabelBayar bukti={pesanan.bukti} />}
            {pesanan.pelanggan.kanal === "uji" && <LabelPercobaan />}
          </p>
          <p className="text-redup">
            {pesanan.cara_terima === "antar" ? "Diantar" : "Diambil"}
            {pesanan.jam_ambil && ` ${tulisJam(pesanan.jam_ambil)}`}
          </p>
          <p className="text-redup">
            {pesanan.jumlah_item} kue, masuk {waktuRingkas(pesanan.dibuat_pada)}
          </p>
          <p className="text-lg font-bold text-beri tabular-nums">{rupiah(pesanan.total)}</p>
        </div>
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
      <div className="flex items-center justify-between gap-4">
        <h1 className="font-serif text-4xl tracking-[-0.015em]">Pesanan</h1>
        <TautanTombol ragam="garis" href="/dashboard/jadwal">
          <CalendarDays aria-hidden className="size-5" />
          Jadwal
        </TautanTombol>
      </div>
      <div className="-mx-5 mt-6 flex gap-2 overflow-x-auto px-5 py-1">
        {KELOMPOK.map(({ nama, status }, i) => {
          const jumlah = cocokTanggal.filter((p) => status.includes(p.status)).length;
          return (
            <button
              key={nama}
              type="button"
              aria-pressed={i === pilihan}
              onClick={() => setPilihan(i)}
              className={`min-h-12 shrink-0 rounded-full px-5 ${
                i === pilihan ? "bg-beri font-semibold text-white" : "bg-putih hover:text-beri"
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
        <ul className="grid gap-3 lg:grid-cols-2">
          {tampil.map((p) => (
            <BarisPesanan key={p.id} pesanan={p} bayarDiMuka={toko.data?.cara_bayar === "di_muka"} />
          ))}
        </ul>
      )}
    </>
  );
}
