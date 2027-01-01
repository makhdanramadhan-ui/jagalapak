"use client";

import type { ReactNode } from "react";
import useSWR from "swr";
import { BagikanToko } from "@/components/bagikan-toko";
import { FotoKue } from "@/components/ui/foto-kue";
import { HargaKue } from "@/components/ui/harga-kue";
import { Gagal, Memuat, PesanGalat } from "@/components/ui/keadaan";
import { Merek } from "@/components/ui/merek";
import { Tenda } from "@/components/ui/tenda";
import { TautanTombol, Tombol } from "@/components/ui/tombol";
import { bacaRekening, tulisSatuRekening } from "@/lib/agen/rekening";
import { rupiah } from "@/lib/format";
import { api, kirim } from "@/lib/klien/api";
import { useAksi } from "@/lib/klien/use-aksi";
import { tulisJumlah } from "@/lib/satuan";
import type { Pendampingan, Pengetahuan, Produk, Toko } from "@/lib/tipe";

function Bagian({ judul, ubah, children }: { judul: string; ubah: string; children: ReactNode }) {
  return (
    <section className="mb-4 rounded-3xl bg-putih px-6 py-5">
      <div className="mb-2 flex items-center justify-between gap-4">
        <h2 className="font-serif text-2xl text-beri">{judul}</h2>
        <TautanTombol ragam="polos" href={ubah} aria-label={`Ubah ${judul.toLowerCase()}`}>
          Ubah
        </TautanTombol>
      </div>
      {children}
    </section>
  );
}

function tulisJadwal({ minimal_hari_pesan, kapasitas_harian }: Toko): string {
  if (minimal_hari_pesan === null) return "Belum diisi";
  const jarak =
    minimal_hari_pesan === 0
      ? "Bisa dipesan untuk hari itu juga"
      : `Dipesan paling lambat ${minimal_hari_pesan} hari sebelumnya`;
  return kapasitas_harian ? `${jarak}, paling banyak ${kapasitas_harian} pesanan sehari` : jarak;
}

function barisBayar(toko: Toko): string[] {
  if (!toko.cara_bayar) return ["Belum diisi"];
  if (toko.cara_bayar === "saat_ambil") return ["Dibayar saat kue diambil"];
  const qris = toko.qris_url ? [`QRIS${toko.nama_penerima ? ` a.n. ${toko.nama_penerima}` : ""}`] : [];
  return ["Dibayar sebelum kue dibuat", ...qris, ...bacaRekening(toko).map(tulisSatuRekening)];
}

function tulisAntar({ ongkir, wilayah_antar }: Toko): string {
  if (ongkir === null) return "Pesanan diambil sendiri";
  return [ongkir === 0 ? "Bisa diantar, gratis" : `Bisa diantar, ongkir ${rupiah(ongkir)}`, wilayah_antar].filter(Boolean).join(", ");
}

export function PeriksaToko() {
  const toko = useSWR("/api/toko-saya", api<Toko>);
  const produk = useSWR("/api/produk", api<Produk[]>);
  const aturan = useSWR("/api/pengetahuan", api<Pengetahuan[]>);
  const pendamping = useSWR("/api/pendamping", api<Pendampingan>);
  const { sibuk, galat, jalankan } = useAksi();
  const sumber = [toko, produk, aturan, pendamping];
  const rusak = sumber.find((s) => s.error && !s.data);

  if (rusak) {
    return (
      <main className="mx-auto max-w-2xl px-5 py-10">
        <Gagal galat={rusak.error} onUlang={() => sumber.forEach((s) => void s.mutate())} />
      </main>
    );
  }
  if (!toko.data || !produk.data || !aturan.data || !pendamping.data) {
    return (
      <main className="mx-auto max-w-2xl px-5 py-10">
        <Memuat baris={4} />
      </main>
    );
  }

  const isi = toko.data;
  if (isi.status === "aktif" && isi.slug) {
    return (
      <main className="flex min-h-dvh flex-col bg-lembut">
        <Tenda />
        <div className="mx-auto my-auto flex max-w-2xl flex-col px-5 py-10">
          <h1 className="font-serif text-5xl leading-tight tracking-[-0.02em] text-beri sm:text-6xl">
            {isi.nama} sudah buka
          </h1>
          <p className="mt-4 mb-8 text-xl text-redup">Bagikan alamatnya ke pembeli.</p>
          <BagikanToko slug={isi.slug} nama={isi.nama ?? "Toko kue"} />
          <TautanTombol ragam="polos" href="/dashboard" className="mt-6 self-start">
            Lihat pesanan masuk
          </TautanTombol>
        </div>
      </main>
    );
  }

  const kue = produk.data.filter((p) => p.aktif);
  const siap = pendamping.data.kemajuan.siap_dibuka;
  return (
    <main className="min-h-dvh bg-lembut">
      <div className="mx-auto max-w-2xl px-5 pt-4 pb-36">
        <Merek />
        <h1 className="mt-8 mb-6 font-serif text-4xl tracking-[-0.015em]">Sudah benar semua?</h1>

        <Bagian judul="Toko" ubah="/dashboard/toko">
          <p className="text-lg font-semibold">{isi.nama ?? "Nama belum diisi"}</p>
          {[isi.deskripsi, isi.alamat, isi.jam_buka].filter(Boolean).map((baris) => (
            <p key={baris}>{baris}</p>
          ))}
        </Bagian>
        <Bagian judul="Kue" ubah="/dashboard/kue">
          {kue.length === 0 && <p>Belum ada kue</p>}
          <ul className="divide-y divide-garis">
            {kue.map((p) => (
              <li key={p.id} className="flex items-center gap-4 py-3">
                <FotoKue url={p.foto_url} nama={p.nama} sizes="64px" className="size-16 shrink-0 rounded-xl" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{p.nama}</p>
                  <p className="text-redup">
                    {p.cara_jual === "siap" ? `Sudah jadi, ada ${tulisJumlah(p.stok, p)}` : "Dibuat setelah dipesan"}
                  </p>
                </div>
                <HargaKue kue={p} className="text-right" />
              </li>
            ))}
          </ul>
        </Bagian>
        <Bagian judul="Jadwal" ubah="/dashboard/toko#jadwal">
          <p>{tulisJadwal(isi)}</p>
        </Bagian>
        <Bagian judul="Pembayaran" ubah="/dashboard/toko#bayar">
          {barisBayar(isi).map((baris) => (
            <p key={baris}>{baris}</p>
          ))}
        </Bagian>
        <Bagian judul="Pengantaran" ubah="/dashboard/toko#antar">
          <p>{tulisAntar(isi)}</p>
        </Bagian>
        <Bagian judul="Aturan" ubah="/dashboard/toko#aturan">
          {aturan.data.length === 0 && <p>Belum ada aturan</p>}
          {aturan.data.map((a) => (
            <p key={a.id}>
              <span className="font-semibold">{a.topik}:</span> {a.isi}
            </p>
          ))}
        </Bagian>

        <div className="fixed inset-x-0 bottom-0 bg-putih px-5 py-4 shadow-[0_-8px_24px_-16px_rgb(59_23_32/0.4)]">
          <div className="mx-auto max-w-2xl space-y-3">
            <PesanGalat>{galat}</PesanGalat>
            {siap ? (
              <Tombol
                ragam="terima"
                disabled={sibuk}
                className="w-full"
                onClick={() =>
                  void jalankan(async () => {
                    await toko.mutate(await kirim<Toko>("POST", "/api/toko-saya/buka"), { revalidate: false });
                  })
                }
              >
                {sibuk ? "Membuka toko" : "Buka toko"}
              </Tombol>
            ) : (
              <TautanTombol href="/mulai" className="w-full">
                Lengkapi dulu
              </TautanTombol>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
