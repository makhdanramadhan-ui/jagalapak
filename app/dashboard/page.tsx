"use client";

import { CalendarDays, Check, ChevronDown, ClipboardList, MessageCircle, Search, Store, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import useSWR from "swr";
import { LabelBayar, LabelPercobaan, LabelStatus, LabelTerima } from "@/components/label-status";
import { saringTerima, type SaringanTerima } from "@/components/saring-terima";
import { Isian } from "@/components/ui/isian";
import { Gagal, Kosong, Memuat, PesanGalat } from "@/components/ui/keadaan";
import { TautanTombol, Tombol } from "@/components/ui/tombol";
import { hariIniWib, tambahHari } from "@/lib/agen/tanggal";
import { rupiah, tanggalPanjang, tulisJam, waktuRingkas } from "@/lib/format";
import { api, kirim } from "@/lib/klien/api";
import { useAksi } from "@/lib/klien/use-aksi";
import { usePesananLangsung } from "@/lib/klien/use-pesanan-langsung";
import type { Kanal, Percakapan, PesananDetail, PesananRingkas, StatusPesanan, Toko } from "@/lib/tipe";

const KELOMPOK: { nama: string; status: StatusPesanan[]; kosong: string }[] = [
  { nama: "Baru", status: ["menunggu"], kosong: "Belum ada pesanan baru" },
  { nama: "Diterima", status: ["disetujui", "diproses"], kosong: "Belum ada pesanan yang diterima" },
  { nama: "Siap", status: ["siap_diambil", "siap_dikirim"], kosong: "Belum ada pesanan siap" },
  { nama: "Selesai", status: ["selesai"], kosong: "Belum ada pesanan selesai" },
  { nama: "Batal", status: ["ditolak", "dibatalkan"], kosong: "Tidak ada pesanan batal" },
];

type SaringTanggal = "semua" | "hari_ini" | "besok" | "minggu_ini" | "pilih";

const KANAL_LABEL: Record<Exclude<Kanal, "uji">, { teks: string; gaya: string }> = {
  instagram: { teks: "Instagram", gaya: "bg-[#fce7f3] text-[#9d174d]" },
  whatsapp: { teks: "WhatsApp", gaya: "bg-pandan-muda text-pandan" },
  telegram: { teks: "Telegram", gaya: "bg-[#dff3fb] text-[#0c5c7c]" },
  web: { teks: "Web", gaya: "bg-[#e3edf7] text-[#2a5583]" },
};

const CARA_OPSI: { kunci: SaringanTerima; pendek: string; panjang: string }[] = [
  { kunci: "semua", pendek: "Semua", panjang: "Semua cara" },
  { kunci: "ambil", pendek: "Ambil", panjang: "Ambil di toko" },
  { kunci: "antar", pendek: "Diantar", panjang: "Diantar" },
];

const JEDA_PERIKSA_MS = 30_000;

function PemilihStatusMobile({
  pilihan,
  jumlahPerStatus,
  onPilih,
}: {
  pilihan: number;
  jumlahPerStatus: number[];
  onPilih: (indeks: number) => void;
}) {
  const [terbuka, setTerbuka] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!terbuka) return;
    const klikLuar = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setTerbuka(false);
    };
    const tekanEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTerbuka(false);
    };
    document.addEventListener("mousedown", klikLuar);
    window.addEventListener("keydown", tekanEsc);
    return () => {
      document.removeEventListener("mousedown", klikLuar);
      window.removeEventListener("keydown", tekanEsc);
    };
  }, [terbuka]);

  const aktif = KELOMPOK[pilihan];
  const jumlahAktif = jumlahPerStatus[pilihan] ?? 0;

  return (
    <div ref={ref} className="md:hidden">
      <button
        type="button"
        aria-expanded={terbuka}
        aria-haspopup="listbox"
        aria-label={`Status pesanan: ${aktif.nama}`}
        onClick={() => setTerbuka((v) => !v)}
        className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-full px-4 text-left text-sm font-semibold transition-colors ${
          terbuka ? "border-2 border-beri bg-putih text-tinta" : "bg-beri text-white"
        }`}
      >
        <span className="flex items-center gap-2.5">
          <ClipboardList aria-hidden className={`size-4 shrink-0 ${terbuka ? "text-beri" : "text-white"}`} />
          <span>Status: {aktif.nama}</span>
        </span>
        <span className="flex items-center gap-2">
          {jumlahAktif > 0 && (
            <span
              className={`inline-grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-xs font-bold tabular-nums ${
                terbuka ? "bg-lembut text-beri" : "bg-white/25 text-white"
              }`}
            >
              {jumlahAktif}
            </span>
          )}
          <ChevronDown
            aria-hidden
            className={`size-4 shrink-0 transition-transform duration-150 ${
              terbuka ? "rotate-180 text-beri" : "text-white/90"
            }`}
          />
        </span>
      </button>

      {terbuka && (
        <ul
          role="listbox"
          aria-label="Pilih status pesanan"
          className="muncul mt-2 space-y-1 rounded-3xl border border-garis bg-putih p-2 shadow-[0_14px_30px_-14px_rgb(59_23_32/0.35)]"
        >
          {KELOMPOK.map(({ nama }, i) => {
            const dipilih = i === pilihan;
            const jumlah = jumlahPerStatus[i] ?? 0;
            return (
              <li key={nama} role="option" aria-selected={dipilih}>
                <button
                  type="button"
                  onClick={() => {
                    onPilih(i);
                    setTerbuka(false);
                  }}
                  className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl px-4 text-left text-base transition-colors ${
                    dipilih ? "bg-lembut font-semibold text-beri" : "text-tinta hover:bg-kertas"
                  }`}
                >
                  <span>{nama}</span>
                  <span className="flex items-center gap-2.5">
                    {jumlah > 0 && (
                      <span
                        className={`inline-grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-xs font-bold tabular-nums ${
                          dipilih ? "bg-beri text-white" : "bg-lembut text-beri"
                        }`}
                      >
                        {jumlah}
                      </span>
                    )}
                    {dipilih && <Check aria-hidden className="size-4 text-beri" />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function LembarTanggal({ tanggal }: { tanggal: string }) {
  const bagian = (opsi: Intl.DateTimeFormatOptions) =>
    new Date(tanggal).toLocaleDateString("id-ID", { ...opsi, timeZone: "UTC" });
  return (
    <time
      dateTime={tanggal}
      aria-label={tanggalPanjang(tanggal)}
      className="w-16 shrink-0 overflow-hidden rounded-2xl bg-lembut text-center"
    >
      <span className="block bg-beri py-0.5 text-sm font-semibold text-white">{bagian({ month: "short" })}</span>
      <span className="block pt-1 text-2xl leading-none font-bold">{bagian({ day: "numeric" })}</span>
      <span className="block pb-1.5 text-sm text-redup">{bagian({ weekday: "short" })}</span>
    </time>
  );
}

function LabelKanal({ kanal }: { kanal: Kanal }) {
  if (kanal === "uji") return <LabelPercobaan />;
  const { teks, gaya } = KANAL_LABEL[kanal];
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${gaya}`}>{teks}</span>;
}

function BarisPesanan({
  pesanan,
  caraBayar,
  onTerima,
}: {
  pesanan: PesananRingkas;
  caraBayar: Toko["cara_bayar"] | undefined;
  onTerima: () => Promise<unknown>;
}) {
  const { sibuk, galat, jalankan } = useAksi();
  return (
    <li className="rounded-3xl bg-putih p-4 transition-shadow duration-200 hover:shadow-[0_10px_24px_-14px_rgb(59_23_32/0.45)]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <Link href={`/dashboard/pesanan/${pesanan.id}`} className="flex min-w-0 flex-1 items-center gap-4">
          <LembarTanggal tanggal={pesanan.tanggal_ambil} />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-lg font-semibold">
                {pesanan.pelanggan.nama ? `${pesanan.pelanggan.nama} · ${pesanan.kode}` : pesanan.kode}
              </span>
              <LabelStatus status={pesanan.status} />
              {caraBayar === "di_muka" && pesanan.status === "menunggu" && <LabelBayar bukti={pesanan.bukti} />}
              <LabelKanal kanal={pesanan.pelanggan.kanal} />
            </p>
            <p className="flex flex-wrap items-center gap-x-3">
              <LabelTerima cara={pesanan.cara_terima} />
              {pesanan.jam_ambil && <span className="tabular-nums">{tulisJam(pesanan.jam_ambil)}</span>}
            </p>
            <p className="text-redup">
              {pesanan.jumlah_item} kue, masuk {waktuRingkas(pesanan.dibuat_pada)}
            </p>
            <p className="text-lg font-bold text-beri tabular-nums">{rupiah(pesanan.total)}</p>
          </div>
        </Link>
        {pesanan.status === "menunggu" && caraBayar === "saat_ambil" && !pesanan.bukti.length && (
          <div className="flex shrink-0 gap-2 sm:pl-2">
            <TautanTombol ragam="garis" href={`/dashboard/pesanan/${pesanan.id}`} className="flex-1 sm:flex-none">
              Detail
            </TautanTombol>
            <Tombol
              ragam="terima"
              disabled={sibuk}
              onClick={() =>
                void jalankan(async () => {
                  await kirim<PesananDetail>("POST", `/api/pesanan/${pesanan.id}/setujui`, {
                    versi: pesanan.versi ?? 1,
                  });
                  await onTerima();
                })
              }
              className="flex-1 sm:flex-none"
            >
              {sibuk ? "Tunggu" : "Terima"}
            </Tombol>
          </div>
        )}
      </div>
      {galat && (
        <div className="mt-3">
          <PesanGalat>{galat}</PesanGalat>
        </div>
      )}
    </li>
  );
}

export default function HalamanPesanan() {
  const [hariIni] = useState(hariIniWib);
  const [pilihan, setPilihan] = useState(0);
  const [saringTanggal, setSaringTanggal] = useState<SaringTanggal>("semua");
  const [tanggal, setTanggal] = useState("");
  const [cara, setCara] = useState<SaringanTerima>("semua");
  const [cari, setCari] = useState("");

  const toko = useSWR("/api/toko-saya", api<Toko>);
  const { data, error, mutate } = useSWR("/api/pesanan", api<PesananRingkas[]>, { refreshInterval: JEDA_PERIKSA_MS });
  const chatPerlu = useSWR("/api/percakapan?perlu_dibalas=true", api<Percakapan[]>, { refreshInterval: JEDA_PERIKSA_MS });
  usePesananLangsung(toko.data?.id);

  const besok = tambahHari(hariIni, 1);
  const akhirMinggu = tambahHari(hariIni, 6);
  const kataKunci = cari.trim().toLowerCase();

  const cocokFilter = (p: PesananRingkas) => {
    if (kataKunci) {
      const nama = (p.pelanggan.nama ?? "").toLowerCase();
      const kode = p.kode.toLowerCase();
      if (!nama.includes(kataKunci) && !kode.includes(kataKunci)) return false;
    }
    if (saringTanggal === "hari_ini") return p.tanggal_ambil === hariIni;
    if (saringTanggal === "besok") return p.tanggal_ambil === besok;
    if (saringTanggal === "minggu_ini") return p.tanggal_ambil >= hariIni && p.tanggal_ambil <= akhirMinggu;
    if (saringTanggal === "pilih" && tanggal) return p.tanggal_ambil === tanggal;
    return true;
  };

  const semua = data ?? [];
  const jumlahBaru = semua.filter((p) => p.status === "menunggu").length;
  const ambilHariIni = semua.filter(
    (p) =>
      p.tanggal_ambil === hariIni &&
      ["menunggu", "disetujui", "diproses", "siap_diambil", "siap_dikirim"].includes(p.status),
  );
  const kueHariIni = ambilHariIni.reduce((total, p) => total + p.jumlah_item, 0);
  const jumlahChat = chatPerlu.data?.length ?? 0;

  const kelompok = KELOMPOK[pilihan];
  const cocokSemua = saringTerima(semua.filter(cocokFilter), cara);
  const jumlahPerStatus = KELOMPOK.map(({ status }) => cocokSemua.filter((p) => status.includes(p.status)).length);
  const tampil = cocokSemua.filter((p) => kelompok.status.includes(p.status));

  const chipTanggal: { kunci: SaringTanggal; teks: string }[] = [
    { kunci: "semua", teks: "Semua tgl" },
    { kunci: "hari_ini", teks: "Hari ini" },
    { kunci: "besok", teks: "Besok" },
    { kunci: "minggu_ini", teks: "7 hari" },
    { kunci: "pilih", teks: "Pilih tanggal" },
  ];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-serif text-4xl tracking-[-0.015em]">Pesanan</h1>
        <div role="group" aria-label="Tampilan pesanan" className="inline-flex rounded-full bg-putih p-1">
          <Link
            href="/dashboard"
            aria-current="page"
            className="inline-flex min-h-10 items-center rounded-full bg-beri px-5 text-sm font-semibold text-white"
          >
            Daftar
          </Link>
          <Link
            href="/dashboard/jadwal"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-5 text-sm font-medium text-redup hover:text-beri"
          >
            <CalendarDays aria-hidden className="size-4" />
            Kalender
          </Link>
        </div>
      </div>

      {data && (
        <section aria-label="Ringkasan hari ini" className="mt-6 grid gap-3 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => {
              setPilihan(0);
              setCara("semua");
              setSaringTanggal("semua");
            }}
            className="flex items-center gap-4 rounded-3xl bg-putih p-4 text-left transition-shadow duration-200 hover:shadow-[0_10px_24px_-14px_rgb(59_23_32/0.4)]"
          >
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-kunyit-muda text-kunyit">
              <ClipboardList aria-hidden className="size-5" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-medium text-redup">Perlu diputuskan</span>
              <span className="block text-2xl font-bold tabular-nums">{jumlahBaru} pesanan</span>
              <span className="block truncate text-sm text-redup">
                {jumlahBaru > 0 ? "Menunggu persetujuan Anda" : "Semua sudah diproses"}
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPilihan(1);
              setCara("semua");
              setSaringTanggal("hari_ini");
            }}
            className="flex items-center gap-4 rounded-3xl bg-putih p-4 text-left transition-shadow duration-200 hover:shadow-[0_10px_24px_-14px_rgb(59_23_32/0.4)]"
          >
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-pandan-muda text-pandan">
              <CalendarDays aria-hidden className="size-5" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-medium text-redup">Jadwal hari ini</span>
              <span className="block text-2xl font-bold tabular-nums">{ambilHariIni.length} pesanan</span>
              <span className="block truncate text-sm text-redup">
                {kueHariIni > 0 ? `Total ${kueHariIni} kue` : "Belum ada pesanan"}
              </span>
            </span>
          </button>

          <Link
            href="/dashboard/chat"
            className="flex items-center gap-4 rounded-3xl bg-putih p-4 transition-shadow duration-200 hover:shadow-[0_10px_24px_-14px_rgb(59_23_32/0.4)]"
          >
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-lembut text-beri">
              <MessageCircle aria-hidden className="size-5" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-medium text-redup">Chat perlu dibalas</span>
              <span className="block text-2xl font-bold text-beri tabular-nums">{jumlahChat} pembeli</span>
              <span className="block truncate text-sm text-redup">
                {jumlahChat > 0 ? "Menunggu balasan Anda" : "Semua chat sudah dibalas"}
              </span>
            </span>
          </Link>
        </section>
      )}

      <div className="mt-6 space-y-3">
        {/* Mobile A: Status dropdown picker */}
        <PemilihStatusMobile pilihan={pilihan} jumlahPerStatus={jumlahPerStatus} onPilih={setPilihan} />

        {/* Desktop Opsi 2: 5-column full-width status bar */}
        <div role="group" aria-label="Status pesanan" className="hidden grid-cols-5 gap-1 rounded-full bg-putih p-1 md:grid">
          {KELOMPOK.map(({ nama }, i) => {
            const jumlah = jumlahPerStatus[i] ?? 0;
            const aktif = i === pilihan;
            return (
              <button
                key={nama}
                type="button"
                aria-pressed={aktif}
                onClick={() => setPilihan(i)}
                className={`flex min-h-11 items-center justify-center gap-1.5 rounded-full px-3 text-base transition-colors ${
                  aktif ? "bg-beri font-semibold text-white" : "text-tinta hover:text-beri"
                }`}
              >
                <span className="truncate">{nama}</span>
                {jumlah > 0 && (
                  <span
                    className={`inline-grid h-5 min-w-5 shrink-0 place-items-center rounded-full px-1 text-xs font-bold tabular-nums ${
                      aktif ? "bg-white/20 text-white" : "bg-lembut text-beri"
                    }`}
                  >
                    {jumlah}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Desktop: Segmented Cara terima + Search + Date Dropdown | Mobile: Search + 2 Dropdowns 50/50 */}
        <div className="flex flex-col gap-2.5 md:flex-row md:items-center">
          {/* Desktop 1-tap segmented Cara terima */}
          <div
            role="group"
            aria-label="Cara terima"
            className="hidden shrink-0 grid-cols-3 gap-1 rounded-full bg-putih p-1 md:grid"
          >
            {CARA_OPSI.map(({ kunci, pendek }) => {
              const aktif = cara === kunci;
              return (
                <button
                  key={kunci}
                  type="button"
                  aria-pressed={aktif}
                  onClick={() => setCara(kunci)}
                  className={`min-h-10 rounded-full px-4 text-sm transition-colors ${
                    aktif ? "bg-tinta font-semibold text-white" : "text-tinta hover:text-beri"
                  }`}
                >
                  {pendek}
                </button>
              );
            })}
          </div>

          <div className="relative min-w-0 flex-1">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-redup" />
            <input
              type="search"
              aria-label="Cari nama pembeli atau kode pesanan"
              placeholder="Cari nama / kode"
              value={cari}
              onChange={(e) => setCari(e.target.value)}
              className="min-h-12 w-full rounded-full bg-putih py-2 pr-10 pl-10 text-sm text-tinta placeholder:text-redup focus:outline-2 focus:outline-offset-0 focus:outline-beri sm:text-base"
            />
            {cari && (
              <button
                type="button"
                aria-label="Hapus pencarian"
                onClick={() => setCari("")}
                className="absolute top-1/2 right-1 grid size-10 -translate-y-1/2 place-items-center rounded-full text-redup hover:text-tinta"
              >
                <X aria-hidden className="size-4" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 md:flex md:shrink-0">
            {/* Mobile Cara terima dropdown */}
            <div className="relative md:hidden">
              <Store
                aria-hidden
                className={`pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 ${
                  cara !== "semua" ? "text-white" : "text-beri"
                }`}
              />
              <select
                aria-label="Cara terima"
                value={cara}
                onChange={(e) => setCara(e.target.value as SaringanTerima)}
                className={`min-h-12 w-full appearance-none rounded-full py-2 pr-8 pl-9 text-sm font-semibold focus:outline-2 focus:outline-offset-2 focus:outline-beri ${
                  cara !== "semua" ? "bg-tinta text-white" : "bg-putih text-tinta"
                }`}
              >
                {CARA_OPSI.map(({ kunci, panjang }) => (
                  <option key={kunci} value={kunci} className="bg-putih text-tinta">
                    {panjang}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden
                className={`pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 ${
                  cara !== "semua" ? "text-white" : "text-redup"
                }`}
              />
            </div>

            {/* Date dropdown (both mobile & desktop) */}
            <div className="relative">
              <CalendarDays
                aria-hidden
                className={`pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 ${
                  saringTanggal !== "semua" ? "text-white" : "text-beri"
                }`}
              />
              <select
                aria-label="Saring tanggal"
                value={saringTanggal}
                onChange={(e) => {
                  const nilai = e.target.value as SaringTanggal;
                  setSaringTanggal(nilai);
                  if (nilai !== "pilih") setTanggal("");
                }}
                className={`min-h-12 w-full appearance-none rounded-full py-2 pr-8 pl-9 text-sm font-semibold focus:outline-2 focus:outline-offset-2 focus:outline-beri sm:text-base ${
                  saringTanggal !== "semua" ? "bg-tinta text-white" : "bg-putih text-tinta"
                }`}
              >
                {chipTanggal.map(({ kunci, teks }) => (
                  <option key={kunci} value={kunci} className="bg-putih text-tinta">
                    {teks}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden
                className={`pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 ${
                  saringTanggal !== "semua" ? "text-white" : "text-redup"
                }`}
              />
            </div>
          </div>
        </div>

        {saringTanggal === "pilih" && (
          <div className="flex items-end gap-3 pt-1">
            <Isian label="Pilih tanggal" type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
            {tanggal && (
              <Tombol
                ragam="polos"
                onClick={() => {
                  setTanggal("");
                  setSaringTanggal("semua");
                }}
              >
                Reset
              </Tombol>
            )}
          </div>
        )}
      </div>

      <div className="mt-4">
        {error && !data && <Gagal galat={error} onUlang={() => void mutate()} />}
        {!error && !data && <Memuat />}
        {data && tampil.length === 0 && (
          <Kosong>{kataKunci || cara !== "semua" || saringTanggal !== "semua" ? "Tidak ada pesanan yang cocok" : kelompok.kosong}</Kosong>
        )}
        {tampil.length > 0 && (
          <ul className="space-y-3">
            {tampil.map((p) => (
              <BarisPesanan key={p.id} pesanan={p} caraBayar={toko.data?.cara_bayar} onTerima={() => mutate()} />
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
