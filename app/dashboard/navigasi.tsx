"use client";

import { CakeSlice, ChartColumn, ClipboardList, MessageCircle, Store } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import useSWR from "swr";
import { api } from "@/lib/klien/api";
import type { Percakapan } from "@/lib/tipe";

const MENU = [
  { alamat: "/dashboard", teks: "Pesanan", Ikon: ClipboardList },
  { alamat: "/dashboard/chat", teks: "Chat", Ikon: MessageCircle },
  { alamat: "/dashboard/kue", teks: "Kue", Ikon: CakeSlice },
  { alamat: "/dashboard/penjualan", teks: "Hasil", Ikon: ChartColumn },
  { alamat: "/dashboard/toko", teks: "Toko", Ikon: Store },
];

const JEDA_PERIKSA_MS = 20_000;

export function Navigasi() {
  const jalur = usePathname();
  const { data } = useSWR("/api/percakapan?perlu_dibalas=true", api<Percakapan[]>, { refreshInterval: JEDA_PERIKSA_MS });
  const belumDibalas = data?.length ?? 0;

  return (
    <nav
      aria-label="Menu toko"
      className="fixed inset-x-0 bottom-0 z-10 bg-putih shadow-[0_-8px_24px_-18px_rgb(59_23_32/0.5)] md:static md:mt-6 md:px-3 md:shadow-none"
    >
      <ul className="flex md:flex-col md:gap-1">
        {MENU.map(({ alamat, teks, Ikon }) => {
          const aktif = alamat === "/dashboard" ? jalur === alamat || /^\/dashboard\/(pesanan|jadwal)/.test(jalur) : jalur.startsWith(alamat);
          return (
            <li key={alamat} className="flex-1">
              <Link
                href={alamat}
                aria-current={aktif ? "page" : undefined}
                className={`relative flex min-h-16 flex-col items-center justify-center gap-1 md:min-h-12 md:flex-row md:justify-start md:gap-3 md:rounded-full md:px-4 ${
                  aktif ? "font-semibold text-beri md:bg-beri md:text-white" : "text-redup hover:text-beri"
                }`}
              >
                <Ikon aria-hidden strokeWidth={aktif ? 2.25 : 1.75} />
                {teks}
                {alamat === "/dashboard/chat" && belumDibalas > 0 && (
                  <span className="absolute top-1.5 right-1/2 grid h-5 min-w-5 translate-x-6 place-items-center rounded-full bg-mentega px-1 text-xs font-bold text-tinta md:static md:ml-auto md:translate-x-0">
                    {belumDibalas}
                    <span className="sr-only"> chat belum dibalas</span>
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
