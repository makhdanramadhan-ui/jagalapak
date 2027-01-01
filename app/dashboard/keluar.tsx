"use client";

import { LogOut } from "lucide-react";
import { PesanGalat } from "@/components/ui/keadaan";
import { matikanNotifikasi } from "@/lib/klien/notifikasi";
import { supabaseBrowser } from "@/lib/klien/supabase";
import { useAksi } from "@/lib/klien/use-aksi";

async function keluar() {
  await matikanNotifikasi().catch(() => {});
  const { error } = await supabaseBrowser().auth.signOut({ scope: "local" });
  if (error) throw new Error("Belum bisa keluar. Coba lagi.");
  location.assign(location.origin);
}

export function Keluar() {
  const { sibuk, galat, jalankan } = useAksi();
  return (
    <>
      <PesanGalat>{galat}</PesanGalat>
      <button
        type="button"
        disabled={sibuk}
        onClick={() => void jalankan(keluar)}
        className="flex min-h-12 w-full items-center gap-3 rounded-full px-4 text-redup hover:bg-lembut hover:text-beri disabled:opacity-50"
      >
        <LogOut aria-hidden strokeWidth={1.75} />
        {sibuk ? "Sedang keluar…" : "Keluar"}
      </button>
    </>
  );
}
