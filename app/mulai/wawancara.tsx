"use client";

import { ArrowLeft, Bot, LayoutDashboard, RotateCcw, Store } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import { Gelembung, SedangMengetik } from "@/components/chat/gelembung";
import { KolomTulis } from "@/components/chat/kolom-tulis";
import { GelembungPendamping } from "@/components/chat/pesan-pendamping";
import { useGulirBawah } from "@/components/chat/use-gulir-bawah";
import { Gagal, Memuat, PesanGalat } from "@/components/ui/keadaan";
import { KabarMasuk } from "@/components/ui/kabar-masuk";
import { Merek } from "@/components/ui/merek";
import { TautanTombol, Tombol } from "@/components/ui/tombol";
import { metodeBelumLengkap } from "@/lib/agen/rekening";
import { api } from "@/lib/klien/api";
import { useObrolan } from "@/lib/klien/use-obrolan";
import type { Kemajuan, KunciLangkah, Toko } from "@/lib/tipe";
import { PanelLangkah } from "./panel-langkah";

const LABEL_LANGKAH: Record<KunciLangkah, { pendek: string; judul: string; ulang: string; opsional?: boolean }> = {
  nama: { pendek: "Nama", judul: "Nama toko", ulang: "Saya mau ubah nama toko" },
  produk: { pendek: "Kue", judul: "Daftar kue", ulang: "Saya mau ubah atau tambah daftar kue" },
  foto: { pendek: "Foto", judul: "Foto kue", ulang: "Saya mau ubah atau tambah foto kue", opsional: true },
  jadwal: { pendek: "Jadwal", judul: "Jadwal & kapasitas", ulang: "Saya mau ubah jadwal dan kapasitas toko" },
  bayar: { pendek: "Bayar", judul: "Pembayaran", ulang: "Saya mau ubah cara pembayaran", opsional: true },
  aturan: { pendek: "Aturan", judul: "Aturan toko", ulang: "Saya mau ubah aturan dan pengantaran toko", opsional: true },
  coba: { pendek: "Coba", judul: "Coba jadi pembeli", ulang: "Saya mau ubah warna toko atau atur bot Telegram", opsional: true },
};

function Langkah({
  kemajuan,
  sibuk,
  onPilih,
}: {
  kemajuan: Kemajuan;
  sibuk: boolean;
  onPilih: (kunci: KunciLangkah) => void;
}) {
  const jumlah = kemajuan.langkah.length;
  const sekarang = kemajuan.langkah.findIndex((l) => l.kunci === kemajuan.berikutnya);
  const infoAktif = kemajuan.berikutnya ? LABEL_LANGKAH[kemajuan.berikutnya] : null;
  const teks =
    sekarang < 0 || !infoAktif
      ? "Semua langkah selesai"
      : `Langkah ${sekarang + 1} dari ${jumlah} · ${infoAktif.judul}${infoAktif.opsional ? " (opsional)" : ""}`;

  return (
    <div className="px-4 pb-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-beri">{teks}</p>
        <p className="text-xs text-redup max-sm:hidden">Klik langkah untuk ubah</p>
      </div>
      <ol className="grid grid-cols-3 gap-1.5 sm:grid-cols-7">
        {kemajuan.langkah.map((l, i) => {
          const selesai = l.selesai || l.dilewati;
          const aktif = l.kunci === kemajuan.berikutnya;
          const gaya = selesai
            ? "bg-pandan-muda text-pandan hover:ring-2 hover:ring-pandan/40"
            : aktif
              ? "bg-beri text-white"
              : "border border-garis bg-kertas text-redup hover:border-beri hover:text-beri";
          return (
            <li key={l.kunci} aria-current={aktif ? "step" : undefined}>
              <button
                type="button"
                disabled={sibuk}
                onClick={() => onPilih(l.kunci)}
                title={`Ulang atau ubah: ${LABEL_LANGKAH[l.kunci].judul}`}
                className={`flex min-h-8 w-full items-center justify-center rounded-full px-2 text-xs font-semibold transition-all duration-200 disabled:opacity-60 ${gaya}`}
              >
                {i + 1}. {LABEL_LANGKAH[l.kunci].pendek}
                {selesai && " ✓"}
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

const HASIL_SISTEM = [
  {
    judul: "Website katalog",
    ringkas: "Etalase menu & harga untuk pembeli",
    Ikon: Store,
    wadah: "bg-lembut text-beri",
  },
  {
    judul: "Dashboard admin",
    ringkas: "Kelola stok, jadwal & pesanan",
    Ikon: LayoutDashboard,
    wadah: "bg-kunyit-muda text-kunyit",
  },
  {
    judul: "Agen AI toko",
    ringkas: "Chat web & bot Telegram 24 jam",
    Ikon: Bot,
    wadah: "bg-pandan-muda text-pandan",
  },
] as const;

function KartuBuilder() {
  return (
    <section aria-label="Yang disiapkan AI Builder" className="rounded-3xl border border-garis bg-putih p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold tracking-[0.08em] text-beri uppercase">AI Builder Kuelola</p>
        <p className="text-xs text-redup">Satu obrolan, tiga hasil siap pakai</p>
      </div>
      <ul className="mt-3 grid gap-2 sm:grid-cols-3">
        {HASIL_SISTEM.map(({ judul, ringkas, Ikon, wadah }) => (
          <li key={judul} className="flex items-start gap-2.5 rounded-2xl bg-kertas p-3">
            <span className={`inline-flex size-8 shrink-0 items-center justify-center rounded-xl ${wadah}`}>
              <Ikon aria-hidden className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-tinta">{judul}</p>
              <p className="text-xs leading-snug text-redup">{ringkas}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Wawancara() {
  const { data, error, mutate, terkirim, sibuk, galat, kirimPesan, ulangSemua } = useObrolan();
  const [konfirmasiUlang, setKonfirmasiUlang] = useState(false);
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
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
            <div className="flex items-center gap-2.5">
              <Link
                href="/"
                aria-label="Kembali ke halaman utama"
                className="inline-flex min-h-9 items-center gap-1 rounded-full border border-garis bg-kertas px-2.5 text-xs font-semibold text-tinta transition-colors hover:border-beri hover:text-beri"
              >
                <ArrowLeft aria-hidden className="size-3.5" />
                <span className="max-sm:hidden">Beranda</span>
              </Link>
              <Merek />
              <span className="rounded-full bg-lembut px-2.5 py-0.5 text-xs font-semibold text-beri">AI Builder</span>
            </div>
            <div className="flex items-center gap-2">
              {data && !sudahBuka && (
                konfirmasiUlang ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={sibuk}
                      onClick={() => {
                        setKonfirmasiUlang(false);
                        ulangSemua();
                      }}
                      className="inline-flex min-h-9 items-center rounded-full bg-bahaya px-3 text-xs font-semibold text-white disabled:opacity-60"
                    >
                      Ya, ulang
                    </button>
                    <button
                      type="button"
                      onClick={() => setKonfirmasiUlang(false)}
                      className="inline-flex min-h-9 items-center rounded-full border border-garis bg-putih px-3 text-xs font-semibold text-tinta"
                    >
                      Batal
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={sibuk}
                    onClick={() => setKonfirmasiUlang(true)}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-garis bg-kertas px-3 text-xs font-semibold text-redup transition-colors hover:border-beri hover:text-beri disabled:opacity-60"
                  >
                    <RotateCcw aria-hidden className="size-3.5" />
                    Ulang awal
                  </button>
                )
              )}
              <TautanTombol ragam="polos" href={menu.alamat}>
                {menu.teks}
              </TautanTombol>
            </div>
          </div>
          {data && !sudahBuka && (
            <Langkah
              kemajuan={data.kemajuan}
              sibuk={sibuk}
              onPilih={(kunci) => kirimPesan(LABEL_LANGKAH[kunci].ulang)}
            />
          )}
        </div>
      </header>

      <div ref={daftar} aria-live="polite" className="flex-1 overflow-y-auto px-4 py-5">
        <div className="mx-auto max-w-2xl space-y-3">
          <KabarMasuk />
          {!sudahBuka && <KartuBuilder />}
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
          {data && <KolomTulis label="Tulis Jawaban Sendiri" sibuk={sibuk} onKirim={kirimPesan} />}
        </div>
      </div>
    </div>
  );
}
