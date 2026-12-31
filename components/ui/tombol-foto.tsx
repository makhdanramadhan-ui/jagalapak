"use client";

import { Camera } from "lucide-react";
import { useRef } from "react";
import { unggahFoto } from "@/lib/klien/foto";
import { useAksi } from "@/lib/klien/use-aksi";
import type { Produk } from "@/lib/tipe";
import { PesanGalat } from "./keadaan";
import { Tombol } from "./tombol";

export function TombolFoto({ kue, onSelesai }: { kue: Produk; onSelesai: () => Promise<unknown> }) {
  const berkas = useRef<HTMLInputElement>(null);
  const { sibuk, galat, jalankan } = useAksi();

  return (
    <div className="space-y-2">
      <input
        ref={berkas}
        type="file"
        accept="image/*"
        className="hidden"
        aria-hidden
        tabIndex={-1}
        onChange={(e) => {
          const foto = e.target.files?.[0];
          e.target.value = "";
          if (!foto) return;
          void jalankan(async () => {
            await unggahFoto(kue.id, foto);
            await onSelesai();
          });
        }}
      />
      <Tombol
        ragam="garis"
        disabled={sibuk}
        onClick={() => berkas.current?.click()}
        aria-label={`${kue.foto_url ? "Ganti" : "Tambah"} foto ${kue.nama}`}
      >
        <Camera aria-hidden className="size-5" />
        {sibuk ? "Mengirim foto" : kue.foto_url ? "Ganti foto" : "Tambah foto"}
      </Tombol>
      <PesanGalat>{galat}</PesanGalat>
    </div>
  );
}
