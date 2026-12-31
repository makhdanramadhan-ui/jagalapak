"use client";

import { Tombol } from "@/components/ui/tombol";

export default function HalamanGangguan({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 px-6 text-center">
      <h1 className="font-serif text-4xl font-medium tracking-[-0.02em]">Sedang ada gangguan</h1>
      <Tombol onClick={reset}>Coba lagi</Tombol>
    </main>
  );
}
