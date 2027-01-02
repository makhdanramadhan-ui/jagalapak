"use client";

import { Minus, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { FotoKue } from "@/components/ui/foto-kue";
import { HargaKue } from "@/components/ui/harga-kue";
import { Isian, IsianPanjang, IsianPilih, PilihSatu } from "@/components/ui/isian";
import { PesanGalat } from "@/components/ui/keadaan";
import { Tombol } from "@/components/ui/tombol";
import { jamWib, pilihanJam } from "@/lib/agen/jam";
import { tutupMingguan } from "@/lib/agen/hari-buka";
import { bacaAturanTarif, bacaTarifOngkir, ringkasWilayah } from "@/lib/agen/ongkir";
import { tambahHari } from "@/lib/agen/tanggal";
import { rupiah, tanggalPanjang, tulisJam } from "@/lib/format";
import { kirim } from "@/lib/klien/api";
import { useAksi } from "@/lib/klien/use-aksi";
import { tulisJumlah } from "@/lib/satuan";
import type { CaraTerima, ProdukPublik as Produk } from "@/lib/tipe";

const BATAS_JUMLAH = 1000;

type Pilihan = Record<string, { jumlah: number; detail: Record<string, string> }>;

type Props = {
  slug: string;
  kue: Produk[];
  awal: string | undefined;
  hariIni: string;
  jarakPreorder: number;
  jamBuka: string;
  ongkir: number | null;
  wilayahAntar: string;
};

function hurufAwalBesar(teks: string): string {
  return teks.charAt(0).toUpperCase() + teks.slice(1);
}

function tanggalSingkatChip(tanggal: string): string {
  return new Date(tanggal).toLocaleDateString("id-ID", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

function daftarTanggalCepat(mulai: string, jamBuka: string, jumlah = 3): string[] {
  const hasil: string[] = [];
  for (let i = 0; i < 21 && hasil.length < jumlah; i += 1) {
    const t = tambahHari(mulai, i);
    if (!tutupMingguan(t, jamBuka)) hasil.push(t);
  }
  return hasil;
}

function PengaturJumlah({ kue, jumlah, onUbah }: { kue: Produk; jumlah: number; onUbah: (jumlah: number) => void }) {
  const maksimal = kue.cara_jual === "siap" ? kue.stok : BATAS_JUMLAH;
  const gayaTombol =
    "grid size-11 place-items-center rounded-full bg-toko text-white transition-transform active:scale-95 disabled:bg-toko-muda disabled:text-redup";
  return (
    <div className="flex shrink-0 items-center">
      {jumlah > 0 && (
        <>
          <button
            type="button"
            aria-label={`Kurangi ${kue.nama}`}
            onClick={() => onUbah(jumlah - 1)}
            className={gayaTombol}
          >
            <Minus aria-hidden className="size-5" />
          </button>
          <output aria-label={`Jumlah ${kue.nama}`} className="w-9 text-center text-lg font-semibold tabular-nums">
            {jumlah}
          </output>
        </>
      )}
      <button
        type="button"
        aria-label={`Tambah ${kue.nama}`}
        disabled={jumlah >= maksimal}
        onClick={() => onUbah(jumlah + 1)}
        className={gayaTombol}
      >
        <Plus aria-hidden className="size-5" />
      </button>
    </div>
  );
}

export function FormulirPesanan({ slug, kue, awal, hariIni, jarakPreorder, jamBuka, ongkir, wilayahAntar }: Props) {
  const router = useRouter();
  const { sibuk, galat, jalankan } = useAksi();
  const percobaan = useRef<{ sidik: string; kunci: string } | null>(null);
  const [pilihan, setPilihan] = useState<Pilihan>(awal ? { [awal]: { jumlah: 1, detail: {} } } : {});
  const [tanggal, setTanggal] = useState("");
  const [pilihLain, setPilihLain] = useState(false);
  const [jam, setJam] = useState("");
  const [cara, setCara] = useState<CaraTerima>("ambil");
  const daftarTarif = bacaTarifOngkir(wilayahAntar);
  const aturanTarif = bacaAturanTarif(wilayahAntar);
  const jangkauanRingkas = ringkasWilayah(wilayahAntar);
  const [ongkirPilihan, setOngkirPilihan] = useState<number>(() => daftarTarif[0]?.harga ?? ongkir ?? 0);
  const [alamat, setAlamat] = useState("");
  const [catatan, setCatatan] = useState("");

  const dipesan = kue.flatMap((k) => (pilihan[k.id]?.jumlah ? [{ kue: k, ...pilihan[k.id] }] : []));
  const diantar = cara === "antar";
  const biayaAntar = diantar && dipesan.length > 0 ? (daftarTarif.length >= 2 ? ongkirPilihan : (ongkir ?? 0)) : 0;
  const total = dipesan.reduce((jumlah, d) => jumlah + d.kue.harga * d.jumlah, biayaAntar);
  const jamTersedia = pilihanJam(jamBuka).filter((j) => tanggal !== hariIni || j > jamWib());
  const jumlahKue = dipesan.reduce((jumlah, d) => jumlah + d.jumlah, 0);
  const adaPreorder = dipesan.some((d) => d.kue.cara_jual === "preorder");
  const minimalTanggal = adaPreorder ? tambahHari(hariIni, jarakPreorder) : hariIni;
  const saranTanggal = daftarTanggalCepat(minimalTanggal, jamBuka, 3);
  const tanggalTercepat = saranTanggal[0] ?? minimalTanggal;
  const tanggalAktif = tanggal && tanggal >= minimalTanggal ? tanggal : "";

  function ubah(id: string, perubahan: Partial<Pilihan[string]>) {
    setPilihan((lama) => ({ ...lama, [id]: { ...(lama[id] ?? { jumlah: 0, detail: {} }), ...perubahan } }));
  }

  function pesan(e: FormEvent) {
    e.preventDefault();
    void jalankan(async () => {
      const isi = {
        item: dipesan.map((d) => ({
          produk_id: d.kue.id,
          jumlah: d.jumlah,
          detail: d.kue.detail_wajib.map((nama) => ({ nama, isi: d.detail[nama] ?? "" })),
        })),
        tanggal_ambil: tanggalAktif,
        jam_ambil: jam,
        cara_terima: cara,
        alamat_antar: diantar ? alamat : undefined,
        ongkir_pilihan: diantar && daftarTarif.length >= 2 ? ongkirPilihan : undefined,
        catatan: catatan || undefined,
        total_dikonfirmasi: total,
      };
      const sidik = JSON.stringify(isi);
      let kunci = percobaan.current?.sidik === sidik ? percobaan.current.kunci : undefined;
      if (!kunci) {
        kunci = crypto.randomUUID();
        percobaan.current = { sidik, kunci };
      }
      await kirim("POST", `/api/toko/${slug}/pesan`, isi, kunci);
      router.push(`/toko/${slug}/chat`);
    });
  }

  if (kue.length === 0) return <p className="px-5 py-20 text-center text-lg text-redup">Semua kue sedang habis</p>;

  return (
    <form onSubmit={pesan} className="mx-auto max-w-2xl space-y-4 px-4 pt-5">
      <ul className="space-y-3">
        {kue.map((k) => {
          const { jumlah, detail } = pilihan[k.id] ?? { jumlah: 0, detail: {} };
          return (
            <li key={k.id} className="rounded-3xl bg-putih p-4">
              <div className="flex items-center gap-3">
                <FotoKue url={k.foto_url} nama={k.nama} sizes="72px" className="size-18 shrink-0 rounded-2xl" />
                <div className="min-w-0 flex-1">
                  <h2 className="font-serif text-xl leading-tight">{k.nama}</h2>
                  {k.deskripsi && <p className="mt-0.5 line-clamp-1 text-sm text-redup">{k.deskripsi}</p>}
                  <HargaKue kue={k} className="mt-1 font-semibold text-toko" />
                  <p className="text-sm text-redup">
                    {k.cara_jual === "siap"
                      ? `Sisa ${tulisJumlah(k.stok, k)}`
                      : jarakPreorder > 0
                        ? `Pre-order minimal ${jarakPreorder} hari`
                        : "Dibuat setelah dipesan"}
                  </p>
                </div>
                <PengaturJumlah kue={k} jumlah={jumlah} onUbah={(j) => ubah(k.id, { jumlah: j })} />
              </div>
              {jumlah > 0 && k.detail_wajib.length > 0 && (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  {k.detail_wajib.map((nama) => (
                    <Isian
                      key={nama}
                      label={hurufAwalBesar(nama)}
                      required
                      maxLength={200}
                      value={detail[nama] ?? ""}
                      onChange={(e) => ubah(k.id, { detail: { ...detail, [nama]: e.target.value } })}
                    />
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <div className="space-y-5 rounded-3xl bg-putih p-5">
        {ongkir !== null && (
          <PilihSatu
            label="Mau diambil atau diantar?"
            nama="cara_terima"
            opsi={[
              { nilai: "ambil", teks: "Ambil sendiri" },
              {
                nilai: "antar",
                teks:
                  daftarTarif.length >= 2
                    ? `Diantar, mulai ${rupiah(Math.min(...daftarTarif.map((t) => t.harga)))}`
                    : aturanTarif
                      ? `Diantar (${aturanTarif})`
                      : `Diantar, ${ongkir === 0 ? "gratis" : rupiah(ongkir)}`,
              },
            ]}
            nilai={cara}
            onPilih={setCara}
          />
        )}
        {diantar && daftarTarif.length >= 2 && (
          <PilihSatu
            label="Pilih jarak / zona antar"
            nama="ongkir_pilihan"
            opsi={daftarTarif.map((t) => ({
              nilai: String(t.harga),
              teks: `${t.label} (${t.harga === 0 ? "Gratis" : rupiah(t.harga)})`,
            }))}
            nilai={String(ongkirPilihan)}
            onPilih={(v) => setOngkirPilihan(Number(v))}
          />
        )}
        {diantar && (
          <div>
            <IsianPanjang
              label="Alamat lengkap"
              required
              maxLength={300}
              rows={2}
              value={alamat}
              onChange={(e) => setAlamat(e.target.value)}
            />
            {jangkauanRingkas && <p className="mt-2 text-redup">Jangkauan: {jangkauanRingkas}</p>}
            {aturanTarif && daftarTarif.length === 0 && (
              <p className="mt-1 text-sm text-redup">Aturan ongkir: {aturanTarif}</p>
            )}
          </div>
        )}
        <div className="space-y-3">
          <p className="font-serif text-2xl">Kapan mau diterima?</p>
          {adaPreorder && jarakPreorder > 0 && (
            <p className="rounded-xl bg-kunyit-muda px-4 py-2.5 text-sm font-medium text-kunyit">
              Karena ada kue pre-order, paling cepat diterima {tanggalPanjang(tanggalTercepat)}.
            </p>
          )}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {saranTanggal.map((t, idx) => {
              const aktif = tanggalAktif === t && !pilihLain;
              return (
                <button
                  key={t}
                  type="button"
                  aria-pressed={aktif}
                  onClick={() => {
                    setTanggal(t);
                    setJam("");
                    setPilihLain(false);
                  }}
                  className={`flex min-h-14 flex-col items-center justify-center rounded-2xl border px-3 py-2 text-center transition-colors ${
                    aktif
                      ? "border-toko bg-toko font-semibold text-white"
                      : "border-garis-tegas bg-putih text-tinta hover:border-toko"
                  }`}
                >
                  <span className="text-sm font-semibold">{tanggalSingkatChip(t)}</span>
                  <span className={`text-xs ${aktif ? "text-white/85" : "text-redup"}`}>
                    {idx === 0 ? "Tercepat" : "Tersedia"}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              aria-pressed={pilihLain}
              onClick={() => setPilihLain(true)}
              className={`flex min-h-14 flex-col items-center justify-center rounded-2xl border px-3 py-2 text-center transition-colors ${
                pilihLain
                  ? "border-toko bg-toko font-semibold text-white"
                  : "border-garis-tegas bg-putih text-tinta hover:border-toko"
              }`}
            >
              <span className="text-sm font-semibold">Tanggal lain</span>
              <span className={`text-xs ${pilihLain ? "text-white/85" : "text-redup"}`}>Kalender</span>
            </button>
          </div>
          {(pilihLain || !saranTanggal.includes(tanggalAktif)) && (
            <Isian
              label="Tanggal"
              type="date"
              required
              min={minimalTanggal}
              value={tanggalAktif}
              onChange={(e) => {
                setTanggal(e.target.value);
                setJam("");
                setPilihLain(true);
              }}
            />
          )}
          <IsianPilih label="Jam" required value={jam} onChange={(e) => setJam(e.target.value)}>
            <option value="">Pilih jam</option>
            {jamTersedia.map((j) => (
              <option key={j} value={j}>
                {tulisJam(j)}
              </option>
            ))}
          </IsianPilih>
          {jamBuka && <p className="text-sm text-redup">Jam buka: {jamBuka}</p>}
        </div>

        <IsianPanjang
          label="Catatan (boleh kosong)"
          maxLength={500}
          rows={2}
          value={catatan}
          onChange={(e) => setCatatan(e.target.value)}
        />
      </div>

      <div className="fixed inset-x-0 bottom-0 bg-putih shadow-[0_-8px_24px_-12px_rgb(59_23_32/0.35)]">
        <div className="mx-auto max-w-2xl space-y-3 px-4 py-4">
          <PesanGalat>{galat}</PesanGalat>
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm text-redup">
                Total{jumlahKue > 0 ? ` (${jumlahKue} kue` : ""}
                {jumlahKue > 0 && tanggalAktif ? ` · ${tanggalSingkatChip(tanggalAktif)}` : ""}
                {jumlahKue > 0 ? ")" : ""}
              </p>
              {biayaAntar > 0 && <p className="text-sm text-redup">Termasuk ongkir {rupiah(biayaAntar)}</p>}
              <p className="text-2xl font-bold tabular-nums">{rupiah(total)}</p>
            </div>
            <Tombol ragam="toko" type="submit" disabled={sibuk || dipesan.length === 0 || !tanggalAktif || !jam} className="min-w-40">
              {sibuk ? "Mengirim" : "Kirim pesanan"}
            </Tombol>
          </div>
        </div>
      </div>
    </form>
  );
}
