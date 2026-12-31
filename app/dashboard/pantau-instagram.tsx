"use client";

import useSWR from "swr";
import { kirim } from "@/lib/klien/api";

const JEDA_PERIKSA_MS = 6000;

const periksa = (alamat: string) => kirim<{ aktif: boolean }>("POST", alamat);

export function PantauInstagram() {
  useSWR("/api/instagram/periksa", periksa, {
    refreshInterval: (data) => (data?.aktif === false ? 0 : JEDA_PERIKSA_MS),
    refreshWhenHidden: true,
  });
  return null;
}
