"use client";

import { ArrowLeft, Bot, Check, ChevronDown, ChevronLeft, ChevronRight, LayoutDashboard, RotateCcw, Store } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import useSWR from "swr";
import logo from "@/app/icon.svg";
import { Gelembung, SedangMengetik } from "@/components/chat/gelembung";
import { KolomTulis } from "@/components/chat/kolom-tulis";
import { GelembungPendamping } from "@/components/chat/pesan-pendamping";
import { useGulirBawah } from "@/components/chat/use-gulir-bawah";
import { Gagal, Memuat, PesanGalat } from "@/components/ui/keadaan";
import { KabarMasuk } from "@/components/ui/kabar-masuk";
import { Merek } from "@/components/ui/merek";
import { Tombol } from "@/components/ui/tombol";
import { metodeBelumLengkap } from "@/lib/agen/rekening";
import { api } from "@/lib/klien/api";
import { useObrolan } from "@/lib/klien/use-obrolan";
import type { Kemajuan, KunciLangkah, Toko } from "@/lib/tipe";
import { PanelLangkah } from "./panel-langkah";

const LABEL_LANGKAH: Record<
  KunciLangkah,
  { pendek: string; judul: string; petunjuk: string; pilihan: string[]; opsional?: boolean }
> = {
  nama: {
    pendek: "Nama",
    judul: "Nama toko",
    petunjuk: 'Tulis nama toko baru yang Kakak mau, misalnya "Kue Bunda".',
    pilihan: [],
  },
  produk: {
    pendek: "Katalog",
    judul: "Katalog & tampilan web",
    petunjuk: 'Atur warna tampilan website katalog (bebas warna atau kode hex #7c3aed) dan daftar kue yang dijual.',
    pilihan: ["Cokelat", "Merah", "Ungu", "Pink"],
  },
  foto: {
    pendek: "Foto",
    judul: "Foto kue",
    petunjuk: "Tambahkan foto kue lewat tombol kamera di bawah, atau lewati dulu.",
    pilihan: ["Lewati dulu", "Tambah kue lain"],
    opsional: true,
  },
  jadwal: {
    pendek: "Jadwal",
    judul: "Jadwal & kapasitas",
    petunjuk: "Tulis perubahan hari buka, jam buka, minimal pesan, atau batas pesanan per hari.",
    pilihan: ["Setiap hari", "Senin-Sabtu", "Senin-Jumat"],
  },
  bayar: {
    pendek: "Bayar",
    judul: "Pembayaran",
    petunjuk: "Pilih bayar di muka (QRIS/transfer) atau bayar saat diambil, atau tambah rekening.",
    pilihan: ["Bayar di muka", "Bayar saat diambil", "Lewati dulu"],
    opsional: true,
  },
  aturan: {
    pendek: "Aturan",
    judul: "Aturan toko",
    petunjuk: "Atur ulang pengantaran (radius & ongkir) atau aturan pembatalan toko.",
    pilihan: ["Diambil sendiri", "Bisa diantar", "Lewati dulu"],
    opsional: true,
  },
  coba: {
    pendek: "Coba",
    judul: "Coba agen AI",
    petunjuk: 'Tekan "Coba jadi pembeli" di bawah untuk tes agen AI toko, atau salin link bot Telegram untuk bio IG.',
    pilihan: ["Lewati dulu", "Nanti saya coba"],
    opsional: true,
  },
};

function Langkah({
  kemajuan,
  fokus,
  sibuk,
  onPilih,
}: {
  kemajuan: Kemajuan;
  fokus: KunciLangkah | null;
  sibuk: boolean;
  onPilih: (kunci: KunciLangkah) => void;
}) {
  const [daftarTerbuka, setDaftarTerbuka] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!daftarTerbuka) return;
    const klikLuar = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) setDaftarTerbuka(false);
    };
    const tekanEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDaftarTerbuka(false);
    };
    document.addEventListener("mousedown", klikLuar);
    window.addEventListener("keydown", tekanEsc);
    return () => {
      document.removeEventListener("mousedown", klikLuar);
      window.removeEventListener("keydown", tekanEsc);
    };
  }, [daftarTerbuka]);

  const jumlah = kemajuan.langkah.length;
  const batas = kemajuan.berikutnya
    ? kemajuan.langkah.findIndex((l) => l.kunci === kemajuan.berikutnya)
    : jumlah - 1;
  const aktifKunci = fokus ?? kemajuan.berikutnya;
  const sekarang = aktifKunci ? kemajuan.langkah.findIndex((l) => l.kunci === aktifKunci) : -1;
  const infoAktif = aktifKunci ? LABEL_LANGKAH[aktifKunci] : null;
  const teks =
    sekarang < 0 || !infoAktif
      ? "Semua langkah selesai"
      : `Langkah ${sekarang + 1} dari ${jumlah} · ${infoAktif.judul}${infoAktif.opsional ? " (opsional)" : ""}`;

  const bisaMundur = sekarang > 0;
  const bisaMaju = sekarang >= 0 && sekarang < batas;

  return (
    <div className="border-t border-garis/70 px-4 pt-2.5 pb-3 sm:border-t-0 sm:pt-0">
      {/* Mobile: Opsi 1 — Bar Progres 7 Segmen + Tombol ‹ › + Dropdown 7 Langkah */}
      <div ref={dropdownRef} className="relative sm:hidden">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            aria-expanded={daftarTerbuka}
            aria-haspopup="listbox"
            onClick={() => setDaftarTerbuka((v) => !v)}
            className="flex min-h-9 min-w-0 flex-1 items-center gap-2 text-left"
          >
            <span className="inline-flex h-7 shrink-0 items-center justify-center rounded-full bg-beri px-2.5 text-xs font-bold text-white tabular-nums">
              {sekarang < 0 ? `${jumlah}/${jumlah}` : `${sekarang + 1}/${jumlah}`}
            </span>
            <span className="truncate text-sm font-bold text-tinta">
              {infoAktif ? infoAktif.judul : "Semua selesai"}
            </span>
            {infoAktif?.opsional && (
              <span className="shrink-0 rounded-full bg-kertas px-2 py-0.5 text-[11px] font-semibold text-redup">
                Opsional
              </span>
            )}
            <ChevronDown
              aria-hidden
              className={`size-4 shrink-0 text-beri transition-transform duration-150 ${daftarTerbuka ? "rotate-180" : ""}`}
            />
          </button>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              disabled={sibuk || !bisaMundur}
              onClick={() => bisaMundur && onPilih(kemajuan.langkah[sekarang - 1].kunci)}
              aria-label="Langkah sebelumnya"
              className="grid size-8 place-items-center rounded-full bg-lembut text-beri transition-colors hover:bg-beri hover:text-white disabled:bg-kertas disabled:text-garis-tegas/50"
            >
              <ChevronLeft aria-hidden className="size-4" />
            </button>
            <button
              type="button"
              disabled={sibuk || !bisaMaju}
              onClick={() => bisaMaju && onPilih(kemajuan.langkah[sekarang + 1].kunci)}
              aria-label="Langkah berikutnya"
              className="grid size-8 place-items-center rounded-full bg-lembut text-beri transition-colors hover:bg-beri hover:text-white disabled:bg-kertas disabled:text-garis-tegas/50"
            >
              <ChevronRight aria-hidden className="size-4" />
            </button>
          </div>
        </div>

        {/* 7-segment progress bar */}
        <div aria-hidden className="mt-2.5 grid grid-cols-7 gap-1.5">
          {kemajuan.langkah.map((l, i) => {
            const selesai = l.selesai || l.dilewati;
            const aktif = l.kunci === aktifKunci;
            const warna = aktif
              ? "bg-beri"
              : selesai
                ? "bg-beri/45"
                : i <= batas
                  ? "bg-lembut"
                  : "bg-garis";
            return <span key={l.kunci} className={`h-1.5 rounded-full transition-colors duration-300 ${warna}`} />;
          })}
        </div>

        {daftarTerbuka && (
          <ol
            role="listbox"
            aria-label="Daftar langkah persiapan toko"
            className="muncul absolute inset-x-0 top-full z-20 mt-2 space-y-1 rounded-3xl border border-garis bg-putih p-2 shadow-[0_16px_36px_-14px_rgb(59_23_32/0.35)]"
          >
            {kemajuan.langkah.map((l, i) => {
              const selesai = l.selesai || l.dilewati;
              const aktif = l.kunci === aktifKunci;
              const bisaDiklik = i <= batas;
              const info = LABEL_LANGKAH[l.kunci];
              return (
                <li key={l.kunci} role="option" aria-selected={aktif}>
                  <button
                    type="button"
                    disabled={sibuk || !bisaDiklik}
                    onClick={() => {
                      onPilih(l.kunci);
                      setDaftarTerbuka(false);
                    }}
                    className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl px-3 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                      aktif
                        ? "bg-lembut font-bold text-beri"
                        : bisaDiklik
                          ? "font-medium text-tinta hover:bg-kertas"
                          : "text-redup"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <span
                        className={`inline-grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold tabular-nums ${
                          aktif
                            ? "bg-beri text-white"
                            : selesai
                              ? "bg-lembut text-beri"
                              : "bg-kertas text-redup"
                        }`}
                      >
                        {selesai && !aktif ? <Check aria-hidden className="size-3.5" /> : i + 1}
                      </span>
                      <span className="truncate">{info.judul}</span>
                    </span>
                    {info.opsional && (
                      <span className="shrink-0 text-xs font-normal text-redup">Opsional</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {/* Desktop: 7 kolom sejajar */}
      <div className="hidden sm:block">
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-beri">{teks}</p>
          <p className="text-xs text-redup">Klik langkah yang sudah dibuka untuk pindah</p>
        </div>
        <ol className="grid grid-cols-7 gap-1.5">
          {kemajuan.langkah.map((l, i) => {
            const selesai = l.selesai || l.dilewati;
            const aktif = l.kunci === aktifKunci;
            const bisaDiklik = i <= batas;
            const gaya = aktif
              ? "bg-beri text-white"
              : selesai
                ? "bg-lembut text-beri hover:ring-2 hover:ring-beri/30"
                : bisaDiklik
                  ? "border border-beri/50 bg-kertas text-beri hover:border-beri"
                  : "border border-garis bg-kertas text-redup/60 cursor-not-allowed";
            return (
              <li key={l.kunci} aria-current={aktif ? "step" : undefined}>
                <button
                  type="button"
                  disabled={sibuk || !bisaDiklik}
                  onClick={() => onPilih(l.kunci)}
                  title={bisaDiklik ? `Pindah ke langkah: ${LABEL_LANGKAH[l.kunci].judul}` : "Selesaikan langkah sebelumnya dulu"}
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
  const [fokusLangkah, setFokusLangkah] = useState<KunciLangkah | null>(null);
  const [sudahKirimDiFokus, setSudahKirimDiFokus] = useState(false);
  const toko = useSWR("/api/toko-saya", api<Toko>);
  const sudahBuka = toko.data?.status === "aktif";
  const daftar = useGulirBawah<HTMLDivElement>(`${data?.pesan.length}-${sibuk}-${data?.kemajuan.berikutnya}`);

  const terakhir = data?.pesan.at(-1);
  const langkah = fokusLangkah ?? data?.kemajuan.berikutnya;
  const kemajuanAktif = data ? { ...data.kemajuan, berikutnya: langkah ?? null } : null;
  const ucapan = data?.pesan.filter((p) => p.dari === "penjual").map((p) => p.isi) ?? [];
  const qrisTerpasang = Boolean(toko.data?.qris_url);
  const menungguQris =
    !sudahBuka &&
    ((toko.data?.cara_bayar === "di_muka" && metodeBelumLengkap(ucapan, toko.data).includes("QRIS")) ||
      (fokusLangkah === "bayar" && toko.data?.cara_bayar === "di_muka"));
  const membahasFoto = langkah === "foto" && (fokusLangkah === "foto" || /foto/i.test(terakhir?.isi ?? ""));
  const pilihan =
    sibuk || langkah === null
      ? []
      : fokusLangkah && !sudahKirimDiFokus
        ? LABEL_LANGKAH[fokusLangkah].pilihan
        : (terakhir?.pilihan ?? []);

  function pilihFokus(kunci: KunciLangkah | null) {
    setFokusLangkah(kunci);
    setSudahKirimDiFokus(false);
  }

  function kirim(teks: string) {
    if (fokusLangkah) setSudahKirimDiFokus(true);
    void kirimPesan(teks, fokusLangkah);
  }

  const menu = sudahBuka
    ? { alamat: "/dashboard", teks: "Ke dashboard" }
    : data?.kemajuan.siap_dibuka
      ? { alamat: "/mulai/periksa", teks: "Periksa toko" }
      : { alamat: "/dashboard/kue", teks: "Isi sendiri" };

  return (
    <div className="flex h-dvh flex-col bg-lembut">
      <header className="bg-putih shadow-[0_6px_20px_-14px_rgb(59_23_32/0.25)]">
        <div className="mx-auto max-w-2xl">
          <div className="flex items-center justify-between gap-2 px-4 py-2.5">
            <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
              <Link
                href="/"
                aria-label="Kembali ke halaman utama"
                className="inline-flex size-9 shrink-0 items-center justify-center gap-1 rounded-full bg-kertas text-xs font-semibold text-tinta transition-colors hover:bg-lembut hover:text-beri sm:w-auto sm:border sm:border-garis sm:px-2.5"
              >
                <ArrowLeft aria-hidden className="size-4 sm:size-3.5" />
                <span className="max-sm:hidden">Beranda</span>
              </Link>

              {/* Mobile: compact 1-row brand + AI Builder subtitle */}
              <Link href="/" className="flex min-w-0 items-center gap-2 sm:hidden">
                <Image src={logo} alt="" className="size-8 shrink-0" />
                <span className="min-w-0 leading-none">
                  <span className="block font-serif text-lg text-beri">Kuelola</span>
                  <span className="block text-[11px] font-semibold text-redup">AI Builder</span>
                </span>
              </Link>

              {/* Desktop: standard brand + badge */}
              <div className="hidden items-center gap-2.5 sm:flex">
                <Merek />
                <span className="rounded-full bg-lembut px-2.5 py-0.5 text-xs font-semibold text-beri">AI Builder</span>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {data && !sudahBuka && (
                konfirmasiUlang ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={sibuk}
                      onClick={() => {
                        setKonfirmasiUlang(false);
                        pilihFokus(null);
                        ulangSemua();
                      }}
                      className="inline-flex min-h-9 items-center rounded-full bg-bahaya px-3 text-xs font-semibold text-white disabled:opacity-60"
                    >
                      Ya, ulang
                    </button>
                    <button
                      type="button"
                      onClick={() => setKonfirmasiUlang(false)}
                      className="inline-flex min-h-9 items-center rounded-full bg-kertas px-3 text-xs font-semibold text-tinta"
                    >
                      Batal
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={sibuk}
                    onClick={() => setKonfirmasiUlang(true)}
                    aria-label="Ulang dari awal"
                    title="Ulang awal"
                    className="inline-flex size-9 items-center justify-center gap-1.5 rounded-full bg-kertas text-xs font-semibold text-redup transition-colors hover:bg-lembut hover:text-beri disabled:opacity-60 sm:w-auto sm:border sm:border-garis sm:px-3"
                  >
                    <RotateCcw aria-hidden className="size-4 sm:size-3.5" />
                    <span className="max-sm:hidden">Ulang awal</span>
                  </button>
                )
              )}
              {!konfirmasiUlang && (
                <Link
                  href={menu.alamat}
                  className={`inline-flex min-h-9 items-center justify-center rounded-full px-3.5 text-xs font-semibold whitespace-nowrap transition-colors sm:min-h-10 sm:px-4 sm:text-sm ${
                    data?.kemajuan.siap_dibuka && !sudahBuka
                      ? "bg-beri text-white hover:bg-beri-tua"
                      : "bg-kertas text-tinta hover:bg-lembut hover:text-beri"
                  }`}
                >
                  {menu.teks}
                </Link>
              )}
            </div>
          </div>
          {data && !sudahBuka && (
            <Langkah
              kemajuan={data.kemajuan}
              fokus={fokusLangkah}
              sibuk={sibuk}
              onPilih={(kunci) => pilihFokus(kunci === data.kemajuan.berikutnya ? null : kunci)}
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
          {fokusLangkah && !sudahBuka && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-garis bg-kertas px-3.5 py-2.5 text-sm">
              <div className="min-w-0">
                <p className="font-semibold text-beri">Ubah {LABEL_LANGKAH[fokusLangkah].judul}</p>
                <p className="text-xs text-redup">{LABEL_LANGKAH[fokusLangkah].petunjuk}</p>
              </div>
              <button
                type="button"
                onClick={() => pilihFokus(null)}
                className="shrink-0 rounded-full border border-garis-tegas bg-putih px-3 py-1 text-xs font-semibold text-tinta hover:border-beri hover:text-beri"
              >
                Kembali ke langkah terkini
              </button>
            </div>
          )}
          <PesanGalat>{galat}</PesanGalat>
          {kemajuanAktif && !sibuk && !sudahBuka && (
            <PanelLangkah
              kemajuan={kemajuanAktif}
              membahasFoto={membahasFoto}
              tampilSemuaFoto={fokusLangkah === "foto"}
              menungguQris={menungguQris}
              qrisTerpasang={qrisTerpasang}
              onBerubah={() => mutate()}
              onFotoLengkap={() => kirim("Fotonya sudah semua")}
              onQrisTerpasang={() => kirim("Foto QRIS sudah saya pasang")}
            />
          )}
          {pilihan.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {pilihan
                .filter((p) => !(membahasFoto && /tambah(kan)? foto/i.test(p)))
                .map((p) => (
                  <Tombol key={p} ragam="garis" onClick={() => kirim(p)}>
                    {p}
                  </Tombol>
                ))}
            </div>
          )}
          {data && <KolomTulis label="Tulis Jawaban Sendiri" sibuk={sibuk} onKirim={kirim} />}
        </div>
      </div>
    </div>
  );
}
