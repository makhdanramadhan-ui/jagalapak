"use client";

import { useId, useState } from "react";
import { Isian, IsianPanjang, PilihSatu } from "@/components/ui/isian";
import { PesanGalat } from "@/components/ui/keadaan";
import { Tombol } from "@/components/ui/tombol";
import { kirim } from "@/lib/klien/api";
import { useAksi } from "@/lib/klien/use-aksi";
import { SATUAN_UMUM } from "@/lib/satuan";
import type { CaraJual, Produk } from "@/lib/tipe";

const CARA_JUAL: { nilai: CaraJual; teks: string }[] = [
  { nilai: "siap", teks: "Sudah jadi" },
  { nilai: "preorder", teks: "Dibuat setelah dipesan" },
];

function hanyaAngka(teks: string): string {
  return teks.replace(/\D/g, "").slice(0, 9);
}

function pisahKoma(teks: string): string[] {
  return teks.split(",").map((t) => t.trim()).filter(Boolean);
}

export function FormulirKue({ kue, onSelesai, onBatal }: {
  kue?: Produk;
  onSelesai: () => Promise<unknown>;
  onBatal: () => void;
}) {
  const [nama, setNama] = useState(kue?.nama ?? "");
  const [harga, setHarga] = useState(kue ? String(kue.harga) : "");
  const [satuan, setSatuan] = useState(kue?.satuan ?? "");
  const idSatuan = useId();
  const [caraJual, setCaraJual] = useState<CaraJual>(kue?.cara_jual ?? "siap");
  const [stok, setStok] = useState(String(kue?.stok ?? ""));
  const [deskripsi, setDeskripsi] = useState(kue?.deskripsi ?? "");
  const [detail, setDetail] = useState(kue?.detail_wajib.join(", ") ?? "");
  const { sibuk, galat, jalankan } = useAksi();

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        void jalankan(async () => {
          const isi = {
            nama,
            harga: Number(harga),
            satuan,
            cara_jual: caraJual,
            stok: Number(stok),
            deskripsi,
            detail_wajib: pisahKoma(detail),
          };
          await (kue ? kirim("PATCH", `/api/produk/${kue.id}`, isi) : kirim("POST", "/api/produk", isi));
          await onSelesai();
        });
      }}
    >
      <Isian label="Nama kue" required maxLength={80} value={nama} onChange={(e) => setNama(e.target.value)} />
      <Isian
        label="Harga"
        inputMode="numeric"
        required
        placeholder="Rp50.000"
        value={harga ? `Rp${Number(harga).toLocaleString("id-ID")}` : ""}
        onChange={(e) => setHarga(hanyaAngka(e.target.value))}
      />
      <Isian
        label="Harga itu untuk satu apa?"
        required
        maxLength={20}
        list={idSatuan}
        placeholder="Contoh: loyang, kotak, potong"
        value={satuan}
        onChange={(e) => setSatuan(e.target.value)}
      />
      <datalist id={idSatuan}>
        {SATUAN_UMUM.map((pilihan) => (
          <option key={pilihan} value={pilihan} />
        ))}
      </datalist>
      <PilihSatu label="Kuenya" nama="cara_jual" opsi={CARA_JUAL} nilai={caraJual} onPilih={setCaraJual} />
      {caraJual === "siap" && (
        <Isian
          label="Ada berapa sekarang?"
          inputMode="numeric"
          required
          value={stok}
          onChange={(e) => setStok(hanyaAngka(e.target.value).slice(0, 5))}
        />
      )}
      <Isian
        label="Apa yang perlu ditanyakan ke pembeli?"
        placeholder="Contoh: rasa, tulisan di kue"
        value={detail}
        onChange={(e) => setDetail(e.target.value)}
      />
      <IsianPanjang label="Cerita singkat kuenya" maxLength={500} value={deskripsi} onChange={(e) => setDeskripsi(e.target.value)} />
      <PesanGalat>{galat}</PesanGalat>
      <div className="flex gap-3">
        <Tombol type="submit" disabled={sibuk}>
          {sibuk ? "Menyimpan" : "Simpan"}
        </Tombol>
        <Tombol ragam="garis" onClick={onBatal}>
          Batal
        </Tombol>
      </div>
    </form>
  );
}
