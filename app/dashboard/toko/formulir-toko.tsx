"use client";

import Image from "next/image";
import { Check, ChevronDown, MessageCircle } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode, type SubmitEvent } from "react";
import { Isian, IsianPanjang, PilihSatu } from "@/components/ui/isian";
import { PesanGalat } from "@/components/ui/keadaan";
import { LogoToko } from "@/components/ui/logo-toko";
import { Tenda } from "@/components/ui/tenda";
import { Tombol } from "@/components/ui/tombol";
import { TombolLogo, TombolQris } from "@/components/ui/tombol-foto";
import { bacaRekening, BATAS_REKENING, tulisRekening, type Rekening } from "@/lib/agen/rekening";
import { kirim } from "@/lib/klien/api";
import { useAksi } from "@/lib/klien/use-aksi";
import type { CaraBayar, Toko } from "@/lib/tipe";
import { gayaWarna, labelWarna, normalisasiWarna, WARNA_BAWAAN, warnaKeHex } from "@/lib/warna";

type Props = { toko: Toko; onBerubah: (toko: Toko) => Promise<unknown> };

const BAYAR: { nilai: CaraBayar; teks: string }[] = [
  { nilai: "di_muka", teks: "Sebelum dibuat" },
  { nilai: "saat_ambil", teks: "Saat diambil" },
];

const GAYA: { nilai: Toko["gaya_bahasa"]; teks: string; ringkas: string; contoh: string }[] = [
  {
    nilai: "santai",
    teks: "Santai",
    ringkas: "Santai · Ramah & akrab",
    contoh: "“Bisa, Kak! Brownies ada, mau ambil kapan?”",
  },
  {
    nilai: "sopan",
    teks: "Sopan",
    ringkas: "Sopan · Rapi & formal",
    contoh: "“Baik, Bapak/Ibu. Brownies tersedia, ingin diambil kapan?”",
  },
];

function useTutupLuar(terbuka: boolean, onTutup: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!terbuka) return;
    const klikLuar = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onTutup();
    };
    const tekanEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onTutup();
    };
    document.addEventListener("mousedown", klikLuar);
    window.addEventListener("keydown", tekanEsc);
    return () => {
      document.removeEventListener("mousedown", klikLuar);
      window.removeEventListener("keydown", tekanEsc);
    };
  }, [terbuka, onTutup]);
  return ref;
}

function PemilihGaya({
  nilai,
  onPilih,
}: {
  nilai: Toko["gaya_bahasa"];
  onPilih: (nilai: Toko["gaya_bahasa"]) => void;
}) {
  const [terbuka, setTerbuka] = useState(false);
  const labelId = useId();
  const ref = useTutupLuar(terbuka, () => setTerbuka(false));
  const aktif = GAYA.find((g) => g.nilai === nilai) ?? GAYA[0];

  return (
    <div ref={ref}>
      <p id={labelId} className="mb-2 font-medium">
        Cara AI bicara
      </p>
      <button
        type="button"
        aria-labelledby={labelId}
        aria-expanded={terbuka}
        aria-haspopup="listbox"
        onClick={() => setTerbuka((v) => !v)}
        className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border bg-putih px-4 text-left text-base text-tinta transition-colors ${
          terbuka ? "border-2 border-beri" : "border-garis-tegas hover:border-beri"
        }`}
      >
        <span className="truncate font-medium">{aktif.ringkas}</span>
        <ChevronDown
          aria-hidden
          className={`size-5 shrink-0 transition-transform duration-150 ${terbuka ? "rotate-180 text-beri" : "text-redup"}`}
        />
      </button>
      {terbuka && (
        <ul
          role="listbox"
          aria-labelledby={labelId}
          className="muncul mt-2 space-y-1.5 rounded-2xl border border-garis bg-putih p-2 shadow-[0_12px_28px_-14px_rgb(59_23_32/0.35)]"
        >
          {GAYA.map((g) => {
            const dipilih = g.nilai === nilai;
            return (
              <li key={g.nilai} role="option" aria-selected={dipilih}>
                <button
                  type="button"
                  onClick={() => {
                    onPilih(g.nilai);
                    setTerbuka(false);
                  }}
                  className={`flex w-full items-start justify-between gap-3 rounded-xl px-3.5 py-3 text-left transition-colors ${
                    dipilih ? "bg-lembut" : "hover:bg-kertas"
                  }`}
                >
                  <div>
                    <span className={`block font-semibold ${dipilih ? "text-beri" : "text-tinta"}`}>{g.teks}</span>
                    <span className="mt-0.5 block text-sm text-redup">{g.contoh}</span>
                  </div>
                  {dipilih && <Check aria-hidden className="mt-0.5 size-5 shrink-0 text-beri" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function PemilihWarna({
  nilai,
  onPilih,
}: {
  nilai: Toko["warna"];
  onPilih: (nilai: Toko["warna"]) => void;
}) {
  const [terbuka, setTerbuka] = useState(false);
  const [hexInput, setHexInput] = useState(() => warnaKeHex(nilai));
  const labelId = useId();
  const ref = useTutupLuar(terbuka, () => setTerbuka(false));
  const aktif = WARNA_BAWAAN.find((w) => w.nilai === nilai);
  const warnaHex = warnaKeHex(nilai);

  return (
    <div ref={ref}>
      <p id={labelId} className="mb-2 font-medium">
        Warna toko
      </p>
      <button
        type="button"
        aria-labelledby={labelId}
        aria-expanded={terbuka}
        aria-haspopup="listbox"
        onClick={() => setTerbuka((v) => !v)}
        className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border bg-putih px-4 text-left text-base text-tinta transition-colors ${
          terbuka ? "border-2 border-beri" : "border-garis-tegas hover:border-beri"
        }`}
      >
        <span className="flex items-center gap-3">
          <span aria-hidden className="size-6 shrink-0 rounded-full" style={{ backgroundColor: warnaHex }} />
          <span className="font-medium">{aktif ? aktif.teks : labelWarna(nilai)}</span>
          <span className="text-sm text-redup">· {aktif ? aktif.keterangan : "Warna kustom"}</span>
        </span>
        <ChevronDown
          aria-hidden
          className={`size-5 shrink-0 transition-transform duration-150 ${terbuka ? "rotate-180 text-beri" : "text-redup"}`}
        />
      </button>
      {terbuka && (
        <div className="muncul mt-2 space-y-2 rounded-2xl border border-garis bg-putih p-2 shadow-[0_12px_28px_-14px_rgb(59_23_32/0.35)]">
          <ul role="listbox" aria-labelledby={labelId} className="space-y-1.5">
            {WARNA_BAWAAN.map((w) => {
              const dipilih = w.nilai === nilai;
              return (
                <li key={w.nilai} role="option" aria-selected={dipilih}>
                  <button
                    type="button"
                    onClick={() => {
                      onPilih(w.nilai);
                      setHexInput(w.hex);
                      setTerbuka(false);
                    }}
                    style={dipilih ? { backgroundColor: w.muda } : undefined}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left transition-colors ${
                      dipilih ? "" : "hover:bg-kertas"
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <span aria-hidden className="flex items-center">
                        <span className="size-6 rounded-full" style={{ backgroundColor: w.hex }} />
                        <span
                          className="-ml-2 size-5 rounded-full border-2"
                          style={{ backgroundColor: w.muda, borderColor: w.hex }}
                        />
                      </span>
                      <span>
                        <span className="block font-semibold" style={dipilih ? { color: w.hex } : undefined}>
                          {w.teks}
                        </span>
                        <span className="block text-sm text-redup">{w.keterangan}</span>
                      </span>
                    </span>
                    {dipilih && <Check aria-hidden className="size-5 shrink-0" style={{ color: w.hex }} />}
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="flex items-center gap-2 border-t border-garis px-2 pt-2.5 pb-1">
            <input
              type="color"
              aria-label="Pilih warna bebas"
              value={warnaHex}
              onChange={(e) => {
                setHexInput(e.target.value);
                onPilih(e.target.value);
              }}
              className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-garis bg-putih p-1"
            />
            <input
              type="text"
              aria-label="Kode warna hex"
              placeholder="#7c3aed"
              value={hexInput}
              onChange={(e) => {
                setHexInput(e.target.value);
                const sah = normalisasiWarna(e.target.value);
                if (sah) onPilih(sah);
              }}
              className="min-h-10 w-full rounded-xl border border-garis-tegas bg-putih px-3 font-mono text-sm text-tinta focus:border-beri focus:outline-none"
            />
          </div>
        </div>
      )}
    </div>
  );
}

function FormulirSimpan({
  isi,
  onBerubah,
  tersimpan,
  setTersimpan,
  children,
}: {
  isi: () => object;
  onBerubah: Props["onBerubah"];
  tersimpan: boolean;
  setTersimpan: (nilai: boolean) => void;
  children: ReactNode;
}) {
  const { sibuk, galat, jalankan } = useAksi();

  function simpan(e: SubmitEvent) {
    e.preventDefault();
    setTersimpan(false);
    void jalankan(async () => {
      await onBerubah(await kirim<Toko>("PATCH", "/api/toko-saya", isi()));
      setTersimpan(true);
    });
  }

  return (
    <form onSubmit={simpan} onChange={() => setTersimpan(false)} className="space-y-5">
      {children}
      <PesanGalat>{galat}</PesanGalat>
      <div className="flex items-center gap-4">
        <Tombol type="submit" disabled={sibuk}>
          {sibuk ? "Menyimpan" : "Simpan"}
        </Tombol>
        <p role="status" className="font-semibold text-pandan">
          {tersimpan && "Tersimpan"}
        </p>
      </div>
    </form>
  );
}

export function FormulirProfil({ toko, onBerubah }: Props) {
  const [nama, setNama] = useState(toko.nama ?? "");
  const [deskripsi, setDeskripsi] = useState(toko.deskripsi);
  const [alamat, setAlamat] = useState(toko.alamat);
  const [jamBuka, setJamBuka] = useState(toko.jam_buka);
  const [gaya, setGaya] = useState(toko.gaya_bahasa);
  const [warna, setWarna] = useState(toko.warna);
  const [tersimpan, setTersimpan] = useState(false);

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[1.25fr_0.9fr]">
      <FormulirSimpan
        onBerubah={onBerubah}
        tersimpan={tersimpan}
        setTersimpan={setTersimpan}
        isi={() => ({ nama, deskripsi, alamat, jam_buka: jamBuka, gaya_bahasa: gaya, warna })}
      >
        <div className="flex flex-wrap items-center gap-4">
          {toko.logo_url && <LogoToko url={toko.logo_url} className="size-20" />}
          <TombolLogo terpasang={Boolean(toko.logo_url)} onSelesai={onBerubah} />
        </div>
        <Isian label="Nama toko" required maxLength={80} value={nama} onChange={(e) => setNama(e.target.value)} />
        <IsianPanjang
          label="Cerita singkat toko"
          maxLength={500}
          value={deskripsi}
          onChange={(e) => setDeskripsi(e.target.value)}
        />
        <Isian label="Alamat" maxLength={300} value={alamat} onChange={(e) => setAlamat(e.target.value)} />
        <Isian
          label="Jam buka"
          maxLength={120}
          placeholder="Senin-Sabtu, 08.00-17.00"
          value={jamBuka}
          onChange={(e) => setJamBuka(e.target.value)}
        />
        <PemilihGaya
          nilai={gaya}
          onPilih={(g) => {
            setGaya(g);
            setTersimpan(false);
          }}
        />
        <PemilihWarna
          nilai={warna}
          onPilih={(w) => {
            setWarna(w);
            setTersimpan(false);
          }}
        />
      </FormulirSimpan>

      <aside aria-label="Pratinjau katalog pembeli" className="lg:sticky lg:top-6">
        <p className="mb-2 text-sm font-medium text-redup">Pratinjau tampilan pembeli</p>
        <div data-warna={warna} style={gayaWarna(warna)} className="overflow-hidden rounded-3xl border border-garis bg-toko-muda">
          <Tenda />
          <div className="px-5 py-6 text-center">
            {toko.logo_url && <LogoToko url={toko.logo_url} className="mx-auto mb-3 size-20" />}
            <p className="font-serif text-3xl text-toko">{nama || "Nama toko Anda"}</p>
            <p className="mt-1 text-sm text-redup">{deskripsi || "Cerita singkat toko kue Anda"}</p>
            <div className="mt-5 rounded-2xl bg-putih p-4 text-left">
              <p className="font-serif text-lg">Contoh kue</p>
              <div className="mt-3 flex items-center justify-between gap-3">
                <span className="font-bold text-toko tabular-nums">Rp55.000</span>
                <span className="rounded-full bg-toko px-4 py-1.5 text-sm font-semibold text-white">Pesan</span>
              </div>
            </div>
            <div className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-toko py-2.5 text-sm font-semibold text-white">
              <MessageCircle aria-hidden className="size-4" />
              Tanya AI / pesan lewat chat
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}

const METODE = ["BCA", "BRI", "BNI", "Mandiri", "BSI", "SeaBank", "GoPay", "DANA", "OVO", "ShopeePay"];
const REKENING_KOSONG: Rekening = { metode: "", nomor: "", atas_nama: "" };

export function FormulirBayar({ toko, onBerubah }: Props) {
  const [tersimpan, setTersimpan] = useState(false);
  const [cara, setCara] = useState<CaraBayar>(toko.cara_bayar ?? "saat_ambil");
  const [rekening, setRekening] = useState(() => bacaRekening(toko));
  const [penerima, setPenerima] = useState(toko.nama_penerima);

  function gantiRekening(baru: Rekening[]) {
    setTersimpan(false);
    setRekening(baru);
  }

  function ubah(urutan: number, perubahan: Partial<Rekening>) {
    gantiRekening(rekening.map((r, i) => (i === urutan ? { ...r, ...perubahan } : r)));
  }

  return (
    <FormulirSimpan
      onBerubah={onBerubah}
      tersimpan={tersimpan}
      setTersimpan={setTersimpan}
      isi={() => ({ cara_bayar: cara, rekening: tulisRekening(rekening), nama_penerima: penerima })}
    >
      <PilihSatu label="Pembeli bayar kapan?" nama="cara_bayar" opsi={BAYAR} nilai={cara} onPilih={setCara} />
      {cara === "di_muka" && (
        <>
          <div className="flex flex-wrap items-center gap-4">
            {toko.qris_url && (
              <Image src={toko.qris_url} alt="QRIS toko Anda" width={120} height={120} unoptimized className="h-auto w-28 rounded-xl" />
            )}
            <TombolQris
              terpasang={toko.qris_url !== null}
              onSelesai={(baru) => {
                setPenerima(baru.nama_penerima);
                return onBerubah(baru);
              }}
            />
          </div>
          {toko.qris_url && (
            <Isian label="Nama di QRIS" maxLength={80} value={penerima} onChange={(e) => setPenerima(e.target.value)} />
          )}
          <datalist id="daftar-metode">
            {METODE.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
          {rekening.map((r, i) => (
            <fieldset key={i} className="space-y-4 rounded-2xl bg-lembut p-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Isian
                  label="Bank atau e-wallet"
                  required
                  maxLength={40}
                  list="daftar-metode"
                  placeholder="Contoh: BCA"
                  value={r.metode}
                  onChange={(e) => ubah(i, { metode: e.target.value })}
                />
                <Isian
                  label="Nomor"
                  required
                  maxLength={40}
                  inputMode="numeric"
                  pattern="[0-9][0-9 .\-]*"
                  placeholder="Contoh: 1234567890"
                  value={r.nomor}
                  onChange={(e) => ubah(i, { nomor: e.target.value })}
                />
              </div>
              <Isian
                label="Atas nama"
                required
                maxLength={80}
                value={r.atas_nama}
                onChange={(e) => ubah(i, { atas_nama: e.target.value })}
              />
              <Tombol ragam="polos" onClick={() => gantiRekening(rekening.filter((_, n) => n !== i))}>
                Hapus
              </Tombol>
            </fieldset>
          ))}
          {rekening.length < BATAS_REKENING && (
            <Tombol ragam="garis" onClick={() => gantiRekening([...rekening, REKENING_KOSONG])}>
              Tambah rekening atau e-wallet
            </Tombol>
          )}
        </>
      )}
    </FormulirSimpan>
  );
}

type PilihanAntar = "tidak" | "gratis" | "ongkir";

const ANTAR: { nilai: PilihanAntar; teks: string }[] = [
  { nilai: "tidak", teks: "Tidak" },
  { nilai: "gratis", teks: "Ya, gratis" },
  { nilai: "ongkir", teks: "Ya, pakai ongkir" },
];

export function FormulirAntar({ toko, onBerubah }: Props) {
  const [tersimpan, setTersimpan] = useState(false);
  const [antar, setAntar] = useState<PilihanAntar>(toko.ongkir === null ? "tidak" : toko.ongkir === 0 ? "gratis" : "ongkir");
  const [ongkir, setOngkir] = useState(toko.ongkir ? String(toko.ongkir) : "");
  const [wilayah, setWilayah] = useState(toko.wilayah_antar);
  const isiOngkir = { tidak: null, gratis: 0, ongkir: Number(ongkir) }[antar];

  return (
    <FormulirSimpan
      onBerubah={onBerubah}
      tersimpan={tersimpan}
      setTersimpan={setTersimpan}
      isi={() => ({ ongkir: isiOngkir, wilayah_antar: antar === "tidak" ? "" : wilayah })}
    >
      <PilihSatu label="Pesanan bisa diantar?" nama="antar" opsi={ANTAR} nilai={antar} onPilih={setAntar} />
      {antar === "ongkir" && (
        <Isian
          label="Ongkir"
          type="number"
          min={500}
          max={1000000}
          required
          placeholder="Contoh: 10000"
          value={ongkir}
          onChange={(e) => setOngkir(e.target.value)}
        />
      )}
      {antar !== "tidak" && (
        <Isian
          label="Paling jauh sampai mana?"
          maxLength={120}
          placeholder="Contoh: 5 km dari toko"
          value={wilayah}
          onChange={(e) => setWilayah(e.target.value)}
        />
      )}
    </FormulirSimpan>
  );
}

export function FormulirJadwal({ toko, onBerubah }: Props) {
  const [minimal, setMinimal] = useState(String(toko.minimal_hari_pesan ?? ""));
  const [kapasitas, setKapasitas] = useState(String(toko.kapasitas_harian ?? ""));
  const [tersimpan, setTersimpan] = useState(false);

  return (
    <FormulirSimpan
      onBerubah={onBerubah}
      tersimpan={tersimpan}
      setTersimpan={setTersimpan}
      isi={() => ({ minimal_hari_pesan: Number(minimal), kapasitas_harian: kapasitas ? Number(kapasitas) : null })}
    >
      <Isian
        label="Kue dipesan berapa hari sebelumnya?"
        type="number"
        min={0}
        max={60}
        required
        placeholder="Contoh: 2"
        value={minimal}
        onChange={(e) => setMinimal(e.target.value)}
      />
      <Isian
        label="Sehari sanggup berapa pesanan?"
        type="number"
        min={1}
        max={1000}
        placeholder="Kosongkan kalau tidak dibatasi"
        value={kapasitas}
        onChange={(e) => setKapasitas(e.target.value)}
      />
    </FormulirSimpan>
  );
}
