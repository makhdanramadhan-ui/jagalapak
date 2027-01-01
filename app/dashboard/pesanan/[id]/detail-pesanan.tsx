"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import { Gelembung } from "@/components/chat/gelembung";
import { FotoPesan } from "@/components/chat/foto-pesan";
import { TeksBertautan } from "@/components/chat/teks-bertautan";
import { LabelPercobaan, LabelStatus } from "@/components/label-status";
import { IsianPanjang } from "@/components/ui/isian";
import { Gagal, Memuat, PesanGalat } from "@/components/ui/keadaan";
import { TautanTombol, Tombol } from "@/components/ui/tombol";
import { rupiah, waktuRingkas, waktuTerima } from "@/lib/format";
import { kalimatJejak } from "@/lib/kalimat-jejak";
import { api, kirim } from "@/lib/klien/api";
import { useAksi } from "@/lib/klien/use-aksi";
import { usePesananLangsung } from "@/lib/klien/use-pesanan-langsung";
import type { PesananDetail, Toko } from "@/lib/tipe";
import { BuktiPembayaran } from "./bukti-pembayaran";

const JEDA_PERIKSA_MS = 10_000;
const ALASAN_CEPAT = ["Tanggalnya sudah penuh", "Bahannya sedang habis", "Toko sedang libur"];

type Aksi = "setujui" | "tolak" | "siap" | "selesai" | "kirim-nota" | "tangani-kiriman";

function Keputusan({ pesanan, onBerubah }: { pesanan: PesananDetail; onBerubah: (isi: PesananDetail) => Promise<unknown> }) {
  const [menolak, setMenolak] = useState(false);
  const [alasan, setAlasan] = useState("");
  const { sibuk, galat, jalankan } = useAksi();
  const lakukan = (aksi: Aksi, isi?: object) =>
    void jalankan(async () => {
      const body = { versi: pesanan.versi ?? 1, ...(aksi === "kirim-nota" && { terbit_ulang: false }), ...isi };
      await onBerubah(await kirim<PesananDetail>("POST", `/api/pesanan/${pesanan.id}/${aksi}`, body));
    });
  const adaNota = pesanan.status === "selesai" && pesanan.pembayaran?.status === "lunas" && pesanan.pelanggan.kanal !== "uji";

  return (
    <div className="space-y-4">
      <PesanGalat>{galat}</PesanGalat>
      {pesanan.gangguan_kiriman && (
        <div className="space-y-3 rounded-xl border p-4">
          <p>Periksa percakapan pelanggan. Pengiriman {adaNota ? "nota" : "instruksi pembayaran"} belum terkonfirmasi.</p>
          {!pesanan.kasus?.some((k) => k.jenis === "jadwal" && k.status === "terbuka") && (
            <Tombol ragam="garis" disabled={sibuk} className="w-full" onClick={() => {
              if (window.confirm("Sudah diperiksa dan pesan memang belum diterima?")) {
                lakukan("tangani-kiriman", { aksi: "konfirmasi_tidak_terkirim" });
              }
            }}>
              Konfirmasi gagal dan kirim lagi
            </Tombol>
          )}
          {!adaNota && (
            <Tombol ragam="bahaya" disabled={sibuk} className="w-full" onClick={() => {
              if (window.confirm("Batalkan pesanan dan lepaskan stok? Periksa juga dana masuk.")) {
                lakukan("tangani-kiriman", { aksi: "batalkan" });
              }
            }}>
              Batalkan pesanan
            </Tombol>
          )}
        </div>
      )}
      {pesanan.status === "menunggu" && !menolak && (
        <div className="grid grid-cols-[1fr_2fr] gap-3">
          <Tombol ragam="bahaya" disabled={sibuk} onClick={() => setMenolak(true)}>
            Tolak
          </Tombol>
          <Tombol ragam="terima" disabled={sibuk} onClick={() => lakukan("setujui")}>
            {sibuk ? "Mohon tunggu" : "Terima pesanan"}
          </Tombol>
        </div>
      )}
      {pesanan.status === "menunggu" && menolak && (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            lakukan("tolak", { alasan });
          }}
        >
          <IsianPanjang
            label="Kenapa ditolak?"
            required
            maxLength={300}
            value={alasan}
            onChange={(e) => setAlasan(e.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            {ALASAN_CEPAT.map((a) => (
              <Tombol key={a} ragam="garis" onClick={() => setAlasan(a)}>
                {a}
              </Tombol>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Tombol ragam="garis" onClick={() => setMenolak(false)}>
              Kembali
            </Tombol>
            <Tombol type="submit" ragam="bahaya" disabled={sibuk || !alasan.trim()}>
              Tolak pesanan
            </Tombol>
          </div>
        </form>
      )}
      {pesanan.status === "diproses" && (
        <Tombol disabled={sibuk} onClick={() => lakukan("siap")} className="w-full">
          {pesanan.cara_terima === "antar" ? "Siap dikirim" : "Siap diambil"}
        </Tombol>
      )}
      {(pesanan.status === "siap_diambil" || pesanan.status === "siap_dikirim") && (
        <Tombol disabled={sibuk} onClick={() => lakukan("selesai")} className="w-full">
          {pesanan.cara_terima === "antar" ? "Sudah diantar" : "Sudah diambil"}
        </Tombol>
      )}
      {adaNota && !pesanan.gangguan_kiriman && (
        <Tombol ragam="garis" disabled={sibuk} onClick={() => lakukan("kirim-nota")} className="w-full">
          Kirim ulang nota
        </Tombol>
      )}
      {adaNota && (
        <TautanTombol ragam="garis" href={`/api/pesanan/${pesanan.id}/nota`} className="w-full">
          Lihat nota
        </TautanTombol>
      )}
    </div>
  );
}

export function DetailPesanan({ id }: { id: string }) {
  const { data, error, mutate } = useSWR(`/api/pesanan/${id}`, api<PesananDetail>, { refreshInterval: JEDA_PERIKSA_MS });
  const toko = useSWR("/api/toko-saya", api<Toko>);
  usePesananLangsung(data?.toko_id);

  if (error && !data) return <Gagal galat={error} onUlang={() => void mutate()} />;
  if (!data) return <Memuat baris={4} />;

  const langkah = data.jejak.flatMap((j) => {
    const kalimat = kalimatJejak(j, data.item);
    return kalimat ? [{ id: j.id, kalimat }] : [];
  });

  return (
    <>
      <Link href="/dashboard" className="-ml-1 inline-flex min-h-12 items-center gap-2 text-redup hover:text-beri">
        <ArrowLeft aria-hidden className="size-5" />
        Semua pesanan
      </Link>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-4xl font-bold tracking-[-0.02em]">{data.kode}</h1>
        <LabelStatus status={data.status} />
        {data.pelanggan.kanal === "uji" && <LabelPercobaan />}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section aria-label="Isi pesanan" className="self-start rounded-3xl bg-putih p-6">
          <p className="text-redup">{data.cara_terima === "antar" ? "Diantar" : "Diambil di toko"}</p>
          <p className="mt-1 font-serif text-2xl">{waktuTerima(data)}</p>
          {data.alamat_antar && <p className="mt-2">{data.alamat_antar}</p>}
          <ul className="mt-6 divide-y divide-garis border-y border-garis">
            {data.item.map((item) => (
              <li key={item.id} className="flex justify-between gap-4 py-4">
                <div>
                  <p className="text-lg font-semibold">
                    {item.jumlah} × {item.nama_produk}
                  </p>
                  {Object.entries(item.detail).map(([nama, isi]) => (
                    <p key={nama} className="first-letter:uppercase">
                      {nama}: {isi}
                    </p>
                  ))}
                </div>
                <p className="shrink-0 tabular-nums">{rupiah(item.harga_satuan * item.jumlah)}</p>
              </li>
            ))}
            {data.ongkir > 0 && (
              <li className="flex justify-between gap-4 py-4">
                Ongkir <span className="tabular-nums">{rupiah(data.ongkir)}</span>
              </li>
            )}
          </ul>
          <p className="flex items-baseline justify-between py-5 text-xl font-semibold">
            Total <span className="tabular-nums">{rupiah(data.total)}</span>
          </p>
          {data.catatan && <p className="pb-5">Catatan: {data.catatan}</p>}
          {data.alasan_tolak && <p className="pb-5">Alasan ditolak: {data.alasan_tolak}</p>}
          {(data.bukti.length > 0 || (toko.data?.cara_bayar === "di_muka" && data.status === "menunggu")) && (
            <BuktiPembayaran bukti={data.bukti} />
          )}
          <Keputusan pesanan={data} onBerubah={(isi) => mutate(isi, { revalidate: false })} />
        </section>

        <section className="rounded-3xl bg-putih p-6">
          <h2 className="font-serif text-2xl">Chat pembeli</h2>
          <div className="mt-4 max-h-[28rem] space-y-3 overflow-y-auto rounded-2xl bg-lembut p-4">
            {data.pesan.map((p) => (
              <Gelembung key={p.id} milikSaya={p.arah === "keluar"} waktu={waktuRingkas(p.dibuat_pada)}>
                <FotoPesan url={p.foto_url} />
                <TeksBertautan>{p.isi}</TeksBertautan>
              </Gelembung>
            ))}
          </div>
          {langkah.length > 0 && (
            <>
              <h2 className="mt-10 font-serif text-2xl">Yang dikerjakan AI</h2>
              <ol className="mt-4 divide-y divide-garis border-y border-garis">
                {langkah.map((l) => (
                  <li key={l.id} className="py-3">
                    {l.kalimat}
                  </li>
                ))}
              </ol>
            </>
          )}
        </section>
      </div>
    </>
  );
}
