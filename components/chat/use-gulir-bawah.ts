"use client";

import { useEffect, useRef } from "react";

export function useGulirBawah<T extends HTMLElement>(penanda: unknown) {
  const ref = useRef<T>(null);

  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight });
  }, [penanda]);

  useEffect(() => {
    const elemen = ref.current;
    if (!elemen) return;
    let tinggi = elemen.clientHeight;
    const pengamat = new ResizeObserver(() => {
      elemen.scrollTop += tinggi - elemen.clientHeight;
      tinggi = elemen.clientHeight;
    });
    pengamat.observe(elemen);
    return () => pengamat.disconnect();
  }, []);

  return ref;
}
