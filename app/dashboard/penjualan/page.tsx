"use client";

import { useState } from "react";
import useSWR from "swr";
import { Gagal, Kosong, Memuat } from "@/components/ui/keadaan";
import { PilihSatu } from "@/components/ui/isian";
import { rupiah, tanggalPanjang, tanggalPendek } from "@/lib/format";
import { api } from "@/lib/klien/api";
import type { Ringkasan } from "@/lib/tipe";

const HARI_MS = 86_400_000;
const RENTANG = [
  { nilai: "7", teks: "7 hari" },
  { nilai: "30", teks: "30 hari" },
];

function rentang(jumlahHari: number): string {
  const wib = (waktu: number) => new Date(waktu).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  const sekarang = Date.now();
  return `dari=${wib(sekarang - (jumlahHari - 1) * HARI_MS)}&sampai=${wib(sekarang)}`;
}

function GrafikHarian({ harian }: Pick<Ringkasan, "harian">) {
  const puncak = Math.max(...harian.map((h) => h.total), 1);
  const terbaik = harian.find((h) => h.total === puncak) ?? harian[0];
  const [tanggalDipilih, setTanggalDipilih] = useState<string | null>(null);
  const aktif = harian.find((h) => h.tanggal === tanggalDipilih) ?? terbaik;

  return (
    <figure>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-lembut px-4 py-3">
        <p className="font-semibold text-beri tabular-nums">
          {tanggalPanjang(aktif.tanggal)} · {rupiah(aktif.total)} ({aktif.jumlah_pesanan} pesanan)
        </p>
        <p className="text-sm text-redup">Ketuk batang untuk melihat hari lain</p>
      </div>
      <div className="flex h-56 items-end gap-px border-b border-garis-tegas sm:gap-1">
        {harian.map((h) => {
          const dipilih = h.tanggal === aktif.tanggal;
          const tinggi = h.total > 0 ? Math.max((h.total / puncak) * 100, 4) : 0;
          return (
            <button
              key={h.tanggal}
              type="button"
              aria-pressed={dipilih}
              aria-label={`${tanggalPanjang(h.tanggal)}, ${rupiah(h.total)}, ${h.jumlah_pesanan} pesanan`}
              onClick={() => setTanggalDipilih(h.tanggal)}
              className="group flex h-full flex-1 flex-col items-center justify-end focus-visible:outline-beri"
            >
              {dipilih && <span aria-hidden className="mb-1.5 size-2 rounded-full bg-beri" />}
              <span
                className={`block w-full rounded-t-md transition-colors ${
                  dipilih ? "bg-beri" : "bg-[#e3a3b2] group-hover:bg-beri/70"
                }`}
                style={{ height: `${tinggi}%` }}
              />
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex justify-between text-sm text-redup">
        <span>{tanggalPendek(harian[0].tanggal)}</span>
        <span>{tanggalPendek(harian[harian.length - 1].tanggal)}</span>
      </div>
    </figure>
  );
}

function KueTerlaris({ terlaris }: Pick<Ringkasan, "terlaris">) {
  const puncak = terlaris[0].jumlah;
  return (
    <ol className="space-y-5">
      {terlaris.map((t) => (
        <li key={t.produk_id}>
          <p className="flex justify-between gap-4">
            <span className="font-semibold">{t.nama_produk}</span>
            <span className="tabular-nums">{t.jumlah} terjual</span>
          </p>
          <div className="mt-2 h-3 rounded-full bg-lembut">
            <div className="h-full rounded-full bg-beri" style={{ width: `${(t.jumlah / puncak) * 100}%` }} />
          </div>
        </li>
      ))}
    </ol>
  );
}

export default function HalamanPenjualan() {
  const [hari, setHari] = useState("30");
  const { data, error, mutate } = useSWR(["ringkasan", hari], () =>
    api<Ringkasan>(`/api/ringkasan?${rentang(Number(hari))}`),
  );

  const adaAktivitas = Boolean(
    data && (data.jumlah_pesanan > 0 || data.total_penjualan !== 0 || data.harian.some((h) => h.total !== 0)),
  );
  const rataRata = data && data.jumlah_pesanan > 0 ? Math.round(data.total_penjualan / data.jumlah_pesanan) : 0;
  const puncak = data && data.harian.length > 0 ? data.harian.reduce((a, b) => (b.total > a.total ? b : a), data.harian[0]) : null;

  return (
    <>
      <h1 className="mb-6 font-serif text-4xl tracking-[-0.015em]">Hasil jualan</h1>
      <PilihSatu label="Lihat" nama="rentang" opsi={RENTANG} nilai={hari} onPilih={setHari} />
      <div className="mt-8">
        {error && !data && <Gagal galat={error} onUlang={() => void mutate()} />}
        {!error && !data && <Memuat />}
        {data && !adaAktivitas && <Kosong>Belum ada penjualan</Kosong>}
        {data && adaAktivitas && (
          <div className="grid gap-5">
            <section aria-label="Ringkasan penjualan" className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-3xl bg-putih p-5">
                <p className="text-sm font-medium text-redup">Total penjualan</p>
                <p className="mt-1 text-2xl font-bold text-beri tabular-nums">{rupiah(data.total_penjualan)}</p>
                <p className="mt-1 text-sm text-redup">Dari {data.jumlah_pesanan} pesanan</p>
              </div>
              <div className="rounded-3xl bg-putih p-5">
                <p className="text-sm font-medium text-redup">Rata-rata per pesanan</p>
                <p className="mt-1 text-2xl font-bold tabular-nums">{rupiah(rataRata)}</p>
                <p className="mt-1 text-sm text-redup">Dalam {hari} hari terakhir</p>
              </div>
              {puncak && (
                <div className="rounded-3xl bg-putih p-5">
                  <p className="text-sm font-medium text-redup">Hari paling ramai</p>
                  <p className="mt-1 text-2xl font-bold tabular-nums">{rupiah(puncak.total)}</p>
                  <p className="mt-1 text-sm text-redup">
                    {tanggalPendek(puncak.tanggal)} · {puncak.jumlah_pesanan} pesanan
                  </p>
                </div>
              )}
            </section>
            <div className="rounded-3xl bg-putih p-6">
              <GrafikHarian key={hari} harian={data.harian} />
            </div>
            {data.terlaris.length > 0 && (
              <section className="rounded-3xl bg-putih p-6">
                <h2 className="mb-5 font-serif text-2xl">Paling laku</h2>
                <KueTerlaris terlaris={data.terlaris} />
              </section>
            )}
          </div>
        )}
      </div>
    </>
  );
}
