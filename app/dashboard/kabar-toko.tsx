"use client";

import useSWR from "swr";
import { TautanTombol } from "@/components/ui/tombol";
import { api } from "@/lib/klien/api";
import type { Toko } from "@/lib/tipe";

export function KabarToko() {
  const { data } = useSWR("/api/toko-saya", api<Toko>);
  if (data?.status !== "persiapan") return null;
  return (
    <div className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-mentega px-5 py-3">
      <p className="font-semibold text-tinta">Toko Anda belum buka</p>
      <TautanTombol ragam="garis" href="/mulai">
        Lanjut siapkan
      </TautanTombol>
    </div>
  );
}
