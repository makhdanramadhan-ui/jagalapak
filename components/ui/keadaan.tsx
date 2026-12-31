import type { ReactNode } from "react";
import { pesanGalat } from "@/lib/klien/api";
import { Tombol } from "./tombol";

export function Memuat({ baris = 3 }: { baris?: number }) {
  return (
    <div role="status" aria-label="Memuat" className="space-y-3">
      {Array.from({ length: baris }, (_, i) => (
        <div key={i} className="h-20 animate-pulse rounded-3xl bg-putih" />
      ))}
    </div>
  );
}

export function Kosong({ children }: { children: ReactNode }) {
  return <p className="rounded-3xl bg-putih px-6 py-14 text-center text-lg text-redup">{children}</p>;
}

export function PesanGalat({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-xl bg-bahaya-muda px-4 py-3 font-medium text-bahaya">
      {children}
    </p>
  );
}

export function Gagal({ galat, onUlang }: { galat: unknown; onUlang: () => void }) {
  return (
    <div className="space-y-4 rounded-3xl bg-putih px-6 py-14 text-center">
      <p role="alert" className="text-lg">
        {pesanGalat(galat)}
      </p>
      <Tombol ragam="garis" onClick={onUlang}>
        Coba lagi
      </Tombol>
    </div>
  );
}
