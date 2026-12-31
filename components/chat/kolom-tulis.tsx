"use client";

import { ArrowUp } from "lucide-react";
import { useState, type KeyboardEvent, type SubmitEvent } from "react";

export function KolomTulis({
  onKirim,
  sibuk = false,
  awal = "",
  label = "Tulis pesan",
}: {
  onKirim: (pesan: string) => void;
  sibuk?: boolean;
  awal?: string;
  label?: string;
}) {
  const [isi, setIsi] = useState(awal);
  const siap = isi.trim().length > 0 && !sibuk;

  function kirim() {
    if (!siap) return;
    onKirim(isi.trim());
    setIsi("");
  }

  function tekan(e: KeyboardEvent) {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    kirim();
  }

  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(e: SubmitEvent) => {
        e.preventDefault();
        kirim();
      }}
    >
      <textarea
        aria-label={label}
        placeholder={label}
        rows={1}
        maxLength={1000}
        value={isi}
        onChange={(e) => setIsi(e.target.value)}
        onKeyDown={tekan}
        className="field-sizing-content max-h-36 min-h-12 flex-1 resize-none rounded-2xl border border-garis-tegas bg-putih px-4 py-3 placeholder:text-redup focus:border-tinta focus:outline-none"
      />
      <button
        type="submit"
        aria-label="Kirim"
        disabled={!siap}
        className="grid size-12 shrink-0 place-items-center rounded-full bg-toko text-white transition-[opacity,transform] duration-150 active:scale-95 disabled:opacity-40"
      >
        <ArrowUp aria-hidden />
      </button>
    </form>
  );
}
