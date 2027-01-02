"use client";

import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import { Isian } from "@/components/ui/isian";
import { Gagal, PesanGalat } from "@/components/ui/keadaan";
import { Tombol } from "@/components/ui/tombol";
import { tanggalPanjang } from "@/lib/format";
import { api, kirim } from "@/lib/klien/api";
import { useAksi } from "@/lib/klien/use-aksi";
import type { Pengetahuan, PesananTerdampak, TanggalTutup, TanggalTutupTersimpan } from "@/lib/tipe";

export function DaftarAturan() {
  const { data, error, mutate } = useSWR("/api/pengetahuan", api<Pengetahuan[]>);
  const [topik, setTopik] = useState("");
  const [isi, setIsi] = useState("");
  const { sibuk, galat, jalankan } = useAksi();

  if (error && !data) return <Gagal galat={error} onUlang={() => void mutate()} />;
  return (
    <div className="space-y-6">
      {data && data.length > 0 && (
        <ul className="divide-y divide-garis border-y border-garis">
          {data.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-4 py-3">
              <p>
                <span className="block font-semibold">{a.topik}</span>
                {a.isi}
              </p>
              <Tombol
                ragam="polos"
                disabled={sibuk}
                aria-label={`Hapus aturan ${a.topik}`}
                onClick={() =>
                  void jalankan(async () => {
                    await kirim("DELETE", `/api/pengetahuan/${a.id}`);
                    await mutate();
                  })
                }
              >
                Hapus
              </Tombol>
            </li>
          ))}
        </ul>
      )}
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          void jalankan(async () => {
            await kirim("PUT", "/api/pengetahuan", { topik, isi });
            await mutate();
            setTopik("");
            setIsi("");
          });
        }}
      >
        <Isian label="Tentang apa?" required maxLength={60} placeholder="Contoh: DP" value={topik} onChange={(e) => setTopik(e.target.value)} />
        <Isian
          label="Aturannya"
          required
          maxLength={500}
          placeholder="Contoh: DP 50% setelah pesanan diterima"
          value={isi}
          onChange={(e) => setIsi(e.target.value)}
        />
        <PesanGalat>{galat}</PesanGalat>
        <Tombol type="submit" disabled={sibuk}>
          Tambah aturan
        </Tombol>
      </form>
    </div>
  );
}

export function DaftarLibur() {
  const { data, error, mutate } = useSWR("/api/tanggal-tutup", api<TanggalTutup[]>);
  const [tanggal, setTanggal] = useState("");
  const [terdampak, setTerdampak] = useState<PesananTerdampak[]>([]);
  const { sibuk, galat, jalankan } = useAksi();

  if (error && !data) return <Gagal galat={error} onUlang={() => void mutate()} />;
  return (
    <div className="space-y-6">
      {data && data.length > 0 && (
        <ul className="divide-y divide-garis border-y border-garis">
          {data.map((t) => (
            <li key={t.tanggal} className="flex items-center justify-between gap-4 py-2">
              <p>{tanggalPanjang(t.tanggal)}</p>
              <Tombol
                ragam="polos"
                disabled={sibuk}
                aria-label={`Hapus libur ${tanggalPanjang(t.tanggal)}`}
                onClick={() =>
                  void jalankan(async () => {
                    await kirim("DELETE", `/api/tanggal-tutup?tanggal=${t.tanggal}`);
                    await mutate();
                  })
                }
              >
                Hapus
              </Tombol>
            </li>
          ))}
        </ul>
      )}
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          void jalankan(async () => {
            const hasil = await kirim<TanggalTutupTersimpan>("POST", "/api/tanggal-tutup", { tanggal });
            setTerdampak(hasil.pesanan_terdampak ?? []);
            await mutate();
            setTanggal("");
          });
        }}
      >
        <Isian label="Libur tanggal berapa?" type="date" required value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
        {terdampak.length > 0 && (
          <div role="status" className="rounded-2xl bg-mentega px-4 py-3 text-sm">
            <p className="font-semibold text-tinta">
              {terdampak.length} pesanan aktif di tanggal ini (tindak lanjuti bila perlu jadwal ulang):
            </p>
            <ul className="mt-1.5 flex flex-wrap gap-2">
              {terdampak.map((p) => (
                <li key={p.id}>
                  <Link href={p.tautan} className="font-semibold text-beri underline">
                    {p.kode}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        <PesanGalat>{galat}</PesanGalat>
        <Tombol type="submit" disabled={sibuk}>
          Tambah libur
        </Tombol>
      </form>
    </div>
  );
}
