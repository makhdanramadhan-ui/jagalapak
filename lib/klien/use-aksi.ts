"use client";

import { useRef, useState } from "react";
import { pesanGalat } from "./api";

export function useAksi() {
  const berjalan = useRef(false);
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);

  async function jalankan(aksi: () => Promise<void>) {
    if (berjalan.current) return;
    berjalan.current = true;
    setSibuk(true);
    setGalat(null);
    try {
      await aksi();
    } catch (g) {
      setGalat(pesanGalat(g));
    } finally {
      berjalan.current = false;
      setSibuk(false);
    }
  }

  return { sibuk, galat, jalankan };
}
