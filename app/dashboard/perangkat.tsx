"use client";

import { BellRing, Download } from "lucide-react";
import { usePathname } from "next/navigation";
import useSWR from "swr";
import { PesanGalat } from "@/components/ui/keadaan";
import { Tombol } from "@/components/ui/tombol";
import { bacaNotifikasi, matikanNotifikasi, nyalakanNotifikasi, type KeadaanNotifikasi } from "@/lib/klien/notifikasi";
import { usePasangAplikasi } from "@/lib/klien/pasang";
import { useAksi } from "@/lib/klien/use-aksi";

const TEKS: Record<KeadaanNotifikasi, string> = {
  tidak_bisa: "Browser ini belum mendukung notifikasi",
  perlu_pasang: "Di iPhone, tekan Bagikan, lalu Tambah ke Layar Utama",
  diblokir: "Notifikasi diblokir di pengaturan browser",
  mati: "Notifikasi pesanan belum nyala",
  nyala: "Notifikasi pesanan sudah nyala di perangkat ini",
};

function useNotifikasi() {
  const { data: keadaan, mutate } = useSWR("notifikasi-perangkat", bacaNotifikasi, { revalidateOnFocus: false });
  const { sibuk, galat, jalankan } = useAksi();
  const ubah = (aksi: () => Promise<void>) =>
    void jalankan(async () => {
      await aksi();
      await mutate();
    });
  return { keadaan, sibuk, galat, nyalakan: () => ubah(nyalakanNotifikasi), matikan: () => ubah(matikanNotifikasi) };
}

export function KabarPerangkat() {
  const jalur = usePathname();
  const { keadaan, sibuk, galat, nyalakan } = useNotifikasi();
  if (jalur !== "/dashboard" || (keadaan !== "mati" && keadaan !== "perlu_pasang")) return null;
  return (
    <div className="mb-8 space-y-3 rounded-3xl bg-putih px-5 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-3 font-semibold">
          <BellRing aria-hidden className="size-5 shrink-0 text-beri" />
          {TEKS[keadaan]}
        </p>
        {keadaan === "mati" && (
          <Tombol disabled={sibuk} onClick={nyalakan}>
            Nyalakan
          </Tombol>
        )}
      </div>
      <PesanGalat>{galat}</PesanGalat>
    </div>
  );
}

export function PengaturanPerangkat() {
  const { keadaan, sibuk, galat, nyalakan, matikan } = useNotifikasi();
  const pasang = usePasangAplikasi();
  return (
    <div className="space-y-4">
      <p>{keadaan ? TEKS[keadaan] : "Memeriksa perangkat"}</p>
      <div className="flex flex-wrap gap-3">
        {keadaan === "mati" && (
          <Tombol disabled={sibuk} onClick={nyalakan}>
            Nyalakan
          </Tombol>
        )}
        {keadaan === "nyala" && (
          <Tombol ragam="garis" disabled={sibuk} onClick={matikan}>
            Matikan
          </Tombol>
        )}
        {pasang && (
          <Tombol ragam="garis" onClick={() => void pasang()}>
            <Download aria-hidden className="size-5" />
            Pasang aplikasi
          </Tombol>
        )}
      </div>
      <PesanGalat>{galat}</PesanGalat>
    </div>
  );
}
