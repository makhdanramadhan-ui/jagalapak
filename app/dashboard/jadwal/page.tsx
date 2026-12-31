"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import { LabelStatus, LabelTerima } from "@/components/label-status";
import { SaringTerima, saringTerima, type SaringanTerima } from "@/components/saring-terima";
import { Gagal, Kosong } from "@/components/ui/keadaan";
import { tutupMingguan } from "@/lib/agen/hari-buka";
import { hariIniWib, tambahHari } from "@/lib/agen/tanggal";
import { tanggalPanjang, tulisJam } from "@/lib/format";
import { api } from "@/lib/klien/api";
import { usePesananLangsung } from "@/lib/klien/use-pesanan-langsung";
import type { PesananTerjadwal, TanggalTutup, Toko } from "@/lib/tipe";

const NAMA_KOLOM = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const JEDA_PERIKSA_MS = 60_000;

function geserBulan(bulan: string, jumlah: number): string {
  const [tahun, urutan] = bulan.split("-").map(Number);
  return new Date(Date.UTC(tahun, urutan - 1 + jumlah, 1)).toISOString().slice(0, 7);
}

function hariDalamBulan(bulan: string): string[] {
  const awal = `${bulan}-01`;
  const jumlah = Number(tambahHari(`${geserBulan(bulan, 1)}-01`, -1).slice(8));
  return Array.from({ length: jumlah }, (_, i) => tambahHari(awal, i));
}

function namaBulan(bulan: string): string {
  return new Date(`${bulan}-01`).toLocaleDateString("id-ID", { month: "long", year: "numeric", timeZone: "UTC" });
}

function Hari({
  tanggal,
  jumlah,
  tutup,
  hariIni,
  dipilih,
  onPilih,
}: {
  tanggal: string;
  jumlah: number;
  tutup: boolean;
  hariIni: boolean;
  dipilih: boolean;
  onPilih: () => void;
}) {
  const latar = dipilih ? "bg-beri text-white" : hariIni ? "bg-lembut" : "hover:bg-lembut";
  return (
    <button
      type="button"
      aria-pressed={dipilih}
      aria-label={`${tanggalPanjang(tanggal)}, ${jumlah > 0 ? `${jumlah} pesanan` : "tidak ada pesanan"}${tutup ? ", tutup" : ""}`}
      onClick={onPilih}
      className={`flex h-16 w-full flex-col items-center gap-1 rounded-2xl pt-2 lg:h-20 ${latar}`}
    >
      <span className={`tabular-nums ${tutup && !dipilih ? "text-redup line-through" : ""} ${hariIni ? "font-bold" : ""}`}>
        {Number(tanggal.slice(8))}
      </span>
      {jumlah > 0 && (
        <span
          className={`grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-sm font-bold tabular-nums ${
            dipilih ? "bg-white text-beri" : "bg-beri text-white"
          }`}
        >
          {jumlah}
        </span>
      )}
    </button>
  );
}

function KartuPesanan({ pesanan }: { pesanan: PesananTerjadwal }) {
  return (
    <li>
      <Link
        href={`/dashboard/pesanan/${pesanan.id}`}
        className="block space-y-2 rounded-3xl bg-putih p-5 transition-shadow duration-200 hover:shadow-[0_10px_24px_-14px_rgb(59_23_32/0.45)]"
      >
        <p className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-serif text-2xl text-beri lining-nums tabular-nums">
            {pesanan.jam_ambil ? tulisJam(pesanan.jam_ambil) : "Tanpa jam"}
          </span>
          <LabelTerima cara={pesanan.cara_terima} />
        </p>
        {pesanan.alamat_antar && <p>{pesanan.alamat_antar}</p>}
        <p className="flex flex-wrap items-center gap-2">
          <span className="text-lg font-semibold">{pesanan.pelanggan.nama ?? pesanan.kode}</span>
          <LabelStatus status={pesanan.status} />
        </p>
        <ul className="space-y-1">
          {pesanan.item.map(({ nama_produk, jumlah, detail }, i) => (
            <li key={i}>
              {jumlah} x {nama_produk}
              {Object.entries(detail).map(([nama, isi]) => (
                <span key={nama} className="block text-redup">
                  {nama}: {isi}
                </span>
              ))}
            </li>
          ))}
        </ul>
        {pesanan.catatan && <p className="text-redup">{pesanan.catatan}</p>}
      </Link>
    </li>
  );
}

export default function HalamanJadwal() {
  const [hariIni] = useState(hariIniWib);
  const [dipilih, setDipilih] = useState(hariIni);
  const [bulan, setBulan] = useState(hariIni.slice(0, 7));
  const [cara, setCara] = useState<SaringanTerima>("semua");
  const hari = hariDalamBulan(bulan);
  const toko = useSWR("/api/toko-saya", api<Toko>);
  const tutup = useSWR("/api/tanggal-tutup", api<TanggalTutup[]>);
  const { data, error, mutate } = useSWR(
    `/api/pesanan/jadwal?dari=${hari[0]}&sampai=${hari[hari.length - 1]}`,
    api<PesananTerjadwal[]>,
    { refreshInterval: JEDA_PERIKSA_MS, keepPreviousData: true },
  );
  usePesananLangsung(toko.data?.id);

  function pindahBulan(jumlah: number) {
    const tujuan = geserBulan(bulan, jumlah);
    setBulan(tujuan);
    setDipilih(hariIni.startsWith(tujuan) ? hariIni : `${tujuan}-01`);
  }

  const kolomAwal = (new Date(hari[0]).getUTCDay() + 6) % 7;
  const pesanan = saringTerima(data ?? [], cara);
  const pesananHariItu = pesanan.filter((p) => p.tanggal_ambil === dipilih);
  const tutupPada = (tanggal: string) =>
    (tutup.data?.some((t) => t.tanggal === tanggal) ?? false) || tutupMingguan(tanggal, toko.data?.jam_buka ?? "");
  const tombolBulan = "grid size-12 place-items-center rounded-full hover:bg-lembut";

  return (
    <>
      <h1 className="font-serif text-4xl tracking-[-0.015em]">Jadwal</h1>
      <div className="mt-6">
        <SaringTerima nilai={cara} onPilih={setCara} />
      </div>
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
        <section aria-label="Kalender" className="rounded-3xl bg-putih p-3 sm:p-5">
          <div className="flex items-center justify-between">
            <button type="button" aria-label="Bulan sebelumnya" onClick={() => pindahBulan(-1)} className={tombolBulan}>
              <ChevronLeft aria-hidden />
            </button>
            <h2 aria-live="polite" className="font-serif text-2xl">
              {namaBulan(bulan)}
            </h2>
            <button type="button" aria-label="Bulan berikutnya" onClick={() => pindahBulan(1)} className={tombolBulan}>
              <ChevronRight aria-hidden />
            </button>
          </div>
          <div aria-hidden className="mt-2 grid grid-cols-7 text-center text-sm text-redup">
            {NAMA_KOLOM.map((nama) => (
              <span key={nama}>{nama}</span>
            ))}
          </div>
          <ul className="mt-2 grid grid-cols-7 gap-1">
            {hari.map((tanggal, i) => (
              <li key={tanggal} style={i === 0 ? { gridColumnStart: kolomAwal + 1 } : undefined}>
                <Hari
                  tanggal={tanggal}
                  jumlah={pesanan.filter((p) => p.tanggal_ambil === tanggal).length}
                  tutup={tutupPada(tanggal)}
                  hariIni={tanggal === hariIni}
                  dipilih={tanggal === dipilih}
                  onPilih={() => setDipilih(tanggal)}
                />
              </li>
            ))}
          </ul>
        </section>
        <section aria-label="Pesanan di tanggal ini" className="space-y-3">
          <h2 className="font-serif text-2xl">{tanggalPanjang(dipilih)}</h2>
          {error && !data && <Gagal galat={error} onUlang={() => void mutate()} />}
          {data && pesananHariItu.length === 0 && <Kosong>{tutupPada(dipilih) ? "Toko tutup" : "Tidak ada pesanan"}</Kosong>}
          <ul className="space-y-3">
            {pesananHariItu.map((p) => (
              <KartuPesanan key={p.id} pesanan={p} />
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
