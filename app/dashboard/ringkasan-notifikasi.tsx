"use client";

import { usePathname } from "next/navigation";
import useSWR from "swr";
import { TautanTombol } from "@/components/ui/tombol";
import { api } from "@/lib/klien/api";

type RingkasanData = {
  ringkasan?: { perlu_tindakan: number; belum_dibaca: number };
};

export function RingkasanNotifikasi() {
  const jalur = usePathname();
  const { data } = useSWR("/api/notifikasi?filter=semua", api<RingkasanData>);
  if (jalur === "/dashboard/notifikasi") return null;
  const perlu = data?.ringkasan?.perlu_tindakan ?? 0;
  const belum = data?.ringkasan?.belum_dibaca ?? 0;
  if (perlu === 0 && belum === 0) return null;

  const bagian: string[] = [];
  if (perlu > 0) bagian.push(`${perlu} perlu tindakan`);
  if (belum > 0) bagian.push(`${belum} belum dibaca`);

  return (
    <div
      role="status"
      className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-putih px-5 py-3 shadow-[0_10px_28px_-16px_rgb(59_23_32/0.14)]"
    >
      <p className="text-sm font-semibold text-tinta">
        Ringkasan notifikasi: {bagian.join(" · ")}
      </p>
      <TautanTombol ragam="garis" href="/dashboard/notifikasi">
        Lihat semua rincian
      </TautanTombol>
    </div>
  );
}
