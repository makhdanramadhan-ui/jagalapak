"use client";

import { useState } from "react";
import useSWR from "swr";
import { Gagal, Kosong, Memuat } from "@/components/ui/keadaan";
import { PilihSatu } from "@/components/ui/isian";
import { rupiah, tanggalPendek } from "@/lib/format";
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
  const puncak = Math.max(...harian.map((h) => h.total));
  const terbaik = harian.find((h) => h.total === puncak);
  return (
    <figure>
      <div className="flex h-56 items-end gap-px border-b border-garis-tegas sm:gap-1">
        {harian.map((h) => (
          <div key={h.tanggal} title={`${tanggalPendek(h.tanggal)}: ${rupiah(h.total)}`} className="flex h-full flex-1 items-end">
            <div
              className={`w-full rounded-t-md ${h === terbaik ? "bg-beri" : "bg-[#e3a3b2]"}`}
              style={{ height: `${(h.total / puncak) * 100}%` }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-redup">
        <span>{tanggalPendek(harian[0].tanggal)}</span>
        <span>{tanggalPendek(harian[harian.length - 1].tanggal)}</span>
      </div>
      {terbaik && (
        <figcaption className="mt-4 text-lg">
          Paling ramai {tanggalPendek(terbaik.tanggal)}, {rupiah(terbaik.total)}
        </figcaption>
      )}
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

  return (
    <>
      <h1 className="mb-6 font-serif text-4xl tracking-[-0.015em]">Hasil jualan</h1>
      <PilihSatu label="Lihat" nama="rentang" opsi={RENTANG} nilai={hari} onPilih={setHari} />
      <div className="mt-8">
        {error && !data && <Gagal galat={error} onUlang={() => void mutate()} />}
        {!error && !data && <Memuat />}
        {data?.jumlah_pesanan === 0 && <Kosong>Belum ada penjualan</Kosong>}
        {data && data.jumlah_pesanan > 0 && (
          <div className="grid gap-5">
            <p className="text-3xl font-bold text-beri sm:text-4xl">
              {rupiah(data.total_penjualan)} dari {data.jumlah_pesanan} pesanan
            </p>
            <div className="rounded-3xl bg-putih p-6">
              <GrafikHarian harian={data.harian} />
            </div>
            <section className="rounded-3xl bg-putih p-6">
              <h2 className="mb-5 font-serif text-2xl">Paling laku</h2>
              <KueTerlaris terlaris={data.terlaris} />
            </section>
          </div>
        )}
      </div>
    </>
  );
}
