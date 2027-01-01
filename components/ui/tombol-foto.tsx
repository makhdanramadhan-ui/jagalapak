"use client";

import { Camera } from "lucide-react";
import { useRef } from "react";
import { unggahFoto, unggahLogo, unggahQris } from "@/lib/klien/foto";
import { useAksi } from "@/lib/klien/use-aksi";
import type { Produk, Toko } from "@/lib/tipe";
import { PesanGalat } from "./keadaan";
import { PilihBerkas } from "./pilih-berkas";
import { Tombol } from "./tombol";

type Props = { teks: string; label?: string; className?: string; onFoto: (foto: File) => Promise<unknown> };

function TombolUnggah({ teks, label, className, onFoto }: Props) {
  const berkas = useRef<HTMLInputElement>(null);
  const { sibuk, galat, jalankan } = useAksi();
  return (
    <div className="space-y-2">
      <PilihBerkas ref={berkas} onFoto={(foto) => void jalankan(async () => void (await onFoto(foto)))} />
      <Tombol
        ragam="garis"
        disabled={sibuk}
        onClick={() => berkas.current?.click()}
        aria-label={label}
        className={className}
      >
        <Camera aria-hidden className="size-5" />
        {sibuk ? "Mengirim foto" : teks}
      </Tombol>
      <PesanGalat>{galat}</PesanGalat>
    </div>
  );
}

export function TombolFoto({
  kue,
  className,
  onSelesai,
}: {
  kue: Produk;
  className?: string;
  onSelesai: () => Promise<unknown>;
}) {
  const aksi = kue.foto_url ? "Ganti" : "Tambah";
  return (
    <TombolUnggah
      teks={`${aksi} foto`}
      label={`${aksi} foto ${kue.nama}`}
      className={className}
      onFoto={async (foto) => {
        await unggahFoto(kue.id, foto);
        await onSelesai();
      }}
    />
  );
}

type PropsToko = { terpasang: boolean; className?: string; onSelesai: (toko: Toko) => unknown };

export function TombolQris({ terpasang, className, onSelesai }: PropsToko) {
  return (
    <TombolUnggah
      teks={terpasang ? "Ganti foto QRIS" : "Pasang foto QRIS"}
      className={className}
      onFoto={async (foto) => onSelesai(await unggahQris(foto))}
    />
  );
}

export function TombolLogo({ terpasang, className, onSelesai }: PropsToko) {
  return (
    <TombolUnggah
      teks={terpasang ? "Ganti logo" : "Pasang logo"}
      className={className}
      onFoto={async (foto) => onSelesai(await unggahLogo(foto))}
    />
  );
}
