"use client";

import { ExternalLink, Store } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import useSWR from "swr";
import { LogoToko } from "@/components/ui/logo-toko";
import { api } from "@/lib/klien/api";
import type { Toko } from "@/lib/tipe";
import { gayaTemaDashboard } from "@/lib/warna";

export function WadahDashboard({ children }: { children: ReactNode }) {
  const { data } = useSWR("/api/toko-saya", api<Toko>);
  return (
    <div
      data-warna={data?.warna}
      style={gayaTemaDashboard(data?.warna)}
      className="min-h-dvh bg-lembut md:grid md:grid-cols-[15rem_1fr]"
    >
      {children}
    </div>
  );
}

export function IdentitasToko() {
  const { data } = useSWR("/api/toko-saya", api<Toko>);
  if (!data?.nama) return null;

  return (
    <div className="mx-3 mt-2 mb-3 rounded-2xl border border-garis bg-toko-muda/70 p-3 md:mt-4 md:mb-0">
      <div className="flex items-center gap-2.5">
        {data.logo_url ? (
          <LogoToko url={data.logo_url} className="size-10 shrink-0" />
        ) : (
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-putih text-toko">
            <Store aria-hidden className="size-5" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold tracking-wide text-redup uppercase">Dashboard Admin</p>
          <p className="truncate font-serif text-lg leading-tight font-bold text-toko">{data.nama}</p>
        </div>
      </div>
      {data.slug && (
        <Link
          href={`/toko/${data.slug}`}
          className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-toko hover:underline"
        >
          Lihat katalog pembeli
          <ExternalLink aria-hidden className="size-3.5" />
        </Link>
      )}
    </div>
  );
}
