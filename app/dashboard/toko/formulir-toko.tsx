"use client";

import Image from "next/image";
import { useState, type ReactNode, type SubmitEvent } from "react";
import { Isian, IsianPanjang, PilihSatu } from "@/components/ui/isian";
import { PesanGalat } from "@/components/ui/keadaan";
import { Tombol } from "@/components/ui/tombol";
import { TombolQris } from "@/components/ui/tombol-foto";
import { bacaRekening, BATAS_REKENING, tulisRekening, type Rekening } from "@/lib/agen/rekening";
import { kirim } from "@/lib/klien/api";
import { useAksi } from "@/lib/klien/use-aksi";
import type { CaraBayar, Toko } from "@/lib/tipe";

type Props = { toko: Toko; onBerubah: (toko: Toko) => Promise<unknown> };

const WARNA: { nilai: Toko["warna"]; teks: string }[] = [
  { nilai: "cokelat", teks: "Cokelat" },
  { nilai: "merah", teks: "Merah" },
  { nilai: "hijau", teks: "Hijau" },
  { nilai: "biru", teks: "Biru" },
];
const GAYA: { nilai: Toko["gaya_bahasa"]; teks: string }[] = [
  { nilai: "santai", teks: "Santai" },
  { nilai: "sopan", teks: "Sopan" },
];

const BAYAR: { nilai: CaraBayar; teks: string }[] = [
  { nilai: "di_muka", teks: "Sebelum dibuat" },
  { nilai: "saat_ambil", teks: "Saat diambil" },
];

function FormulirSimpan({ isi, onBerubah, children }: { isi: () => object; onBerubah: Props["onBerubah"]; children: ReactNode }) {
  const { sibuk, galat, jalankan } = useAksi();
  const [tersimpan, setTersimpan] = useState(false);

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

  return (
    <FormulirSimpan
      onBerubah={onBerubah}
      isi={() => ({ nama, deskripsi, alamat, jam_buka: jamBuka, gaya_bahasa: gaya, warna })}
    >
      <Isian label="Nama toko" required maxLength={80} value={nama} onChange={(e) => setNama(e.target.value)} />
      <IsianPanjang label="Cerita singkat toko" maxLength={500} value={deskripsi} onChange={(e) => setDeskripsi(e.target.value)} />
      <Isian label="Alamat" maxLength={300} value={alamat} onChange={(e) => setAlamat(e.target.value)} />
      <Isian
        label="Jam buka"
        maxLength={120}
        placeholder="Senin-Sabtu, 08.00-17.00"
        value={jamBuka}
        onChange={(e) => setJamBuka(e.target.value)}
      />
      <PilihSatu label="Cara AI bicara" nama="gaya_bahasa" opsi={GAYA} nilai={gaya} onPilih={setGaya} />
      <PilihSatu label="Warna toko" nama="warna" opsi={WARNA} nilai={warna} onPilih={setWarna} />
    </FormulirSimpan>
  );
}

const METODE = ["BCA", "BRI", "BNI", "Mandiri", "BSI", "SeaBank", "GoPay", "DANA", "OVO", "ShopeePay"];
const REKENING_KOSONG: Rekening = { metode: "", nomor: "", atas_nama: "" };

export function FormulirBayar({ toko, onBerubah }: Props) {
  const [cara, setCara] = useState<CaraBayar>(toko.cara_bayar ?? "saat_ambil");
  const [rekening, setRekening] = useState(() => bacaRekening(toko));
  const [penerima, setPenerima] = useState(toko.nama_penerima);

  function ubah(urutan: number, perubahan: Partial<Rekening>) {
    setRekening((lama) => lama.map((r, i) => (i === urutan ? { ...r, ...perubahan } : r)));
  }

  return (
    <FormulirSimpan
      onBerubah={onBerubah}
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
              <Tombol ragam="polos" onClick={() => setRekening(rekening.filter((_, n) => n !== i))}>
                Hapus
              </Tombol>
            </fieldset>
          ))}
          {rekening.length < BATAS_REKENING && (
            <Tombol ragam="garis" onClick={() => setRekening([...rekening, REKENING_KOSONG])}>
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
  const [antar, setAntar] = useState<PilihanAntar>(toko.ongkir === null ? "tidak" : toko.ongkir === 0 ? "gratis" : "ongkir");
  const [ongkir, setOngkir] = useState(toko.ongkir ? String(toko.ongkir) : "");
  const [wilayah, setWilayah] = useState(toko.wilayah_antar);
  const isiOngkir = { tidak: null, gratis: 0, ongkir: Number(ongkir) }[antar];

  return (
    <FormulirSimpan onBerubah={onBerubah} isi={() => ({ ongkir: isiOngkir, wilayah_antar: antar === "tidak" ? "" : wilayah })}>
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

  return (
    <FormulirSimpan
      onBerubah={onBerubah}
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
