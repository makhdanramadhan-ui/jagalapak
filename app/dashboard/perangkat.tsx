"use client";

import { BellRing, Download } from "lucide-react";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { KategoriNotifikasi, Toko } from "@/lib/tipe";
import { api, kirim } from "@/lib/klien/api";
import { supabaseBrowser } from "@/lib/klien/supabase";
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
  dimatikan: "Notifikasi perangkat ini Anda matikan. Riwayat tetap tersedia.",
  mati: "Notifikasi pesanan belum nyala",
  nyala: "Notifikasi pesanan sudah nyala di perangkat ini",
};

function useNotifikasi() {
  const { data: toko, mutate: segarToko } = useSWR("/api/toko-saya", api<Toko>);
  const { data: keadaan, mutate, error } = useSWR(toko ? ["notifikasi-perangkat",toko.id] : null,
    ([,id])=>bacaNotifikasi(id), {errorRetryCount:2});
  const { sibuk, galat, jalankan } = useAksi();
  const ubah = (aksi: () => Promise<void>) =>
    void jalankan(async () => {
      await aksi();
      await mutate();
    });
  return { toko,segarToko,keadaan,sibuk,galat:galat ?? (error?"Belum bisa memeriksa notifikasi. Coba lagi setelah terhubung.":null),
    nyalakan:()=>toko && ubah(()=>nyalakanNotifikasi(toko.id)),matikan:()=>toko && ubah(()=>matikanNotifikasi(toko.id)) };
}

const KATEGORI: { kunci: KategoriNotifikasi; teks: string }[] = [
  { kunci: "pesanan", teks: "Pesanan baru" },
  { kunci: "percakapan", teks: "Percakapan perlu dibalas" },
  { kunci: "pembayaran", teks: "Bukti pembayaran" },
  { kunci: "refund", teks: "Refund" },
];

function PreferensiPush({ toko, segar }: { toko: Toko; segar: () => Promise<unknown> }) {
  const { sibuk, galat, jalankan } = useAksi();
  const [pilihan, setPilihan] = useState<Record<KategoriNotifikasi, boolean>>({
    pesanan: toko.preferensi_push?.pesanan !== false,
    percakapan: toko.preferensi_push?.percakapan !== false,
    pembayaran: toko.preferensi_push?.pembayaran !== false,
    refund: toko.preferensi_push?.refund !== false,
  });
  const ubah = (kunci: KategoriNotifikasi, nyala: boolean) =>
    void jalankan(async () => {
      const baru = { ...pilihan, [kunci]: nyala };
      await kirim("PATCH", "/api/toko-saya", { preferensi_push: baru });
      setPilihan(baru);
      await segar();
    });
  return (
    <div className="space-y-3">
      <p className="font-semibold">Kategori yang dikirim ke HP</p>
      <p className="text-sm text-redup">Riwayat notifikasi tetap tersimpan walau push dimatikan.</p>
      <div className="space-y-2">
        {KATEGORI.map(({ kunci, teks }) => (
          <label key={kunci} className="flex items-center gap-3">
            <input
              type="checkbox"
              className="size-5 accent-beri"
              checked={pilihan[kunci]}
              disabled={sibuk}
              onChange={(e) => ubah(kunci, e.target.checked)}
            />
            {teks}
          </label>
        ))}
      </div>
      {galat && <PesanGalat>{galat}</PesanGalat>}
    </div>
  );
}

export function KabarPerangkat() {
  const jalur = usePathname();
  const { toko, keadaan, sibuk, galat, nyalakan } = useNotifikasi();
  useEffect(()=>{
    if(!toko) return;
    let penggunaAwal: string | null = null;
    const auth = supabaseBrowser().auth;
    void auth.getSession().then(({data}) => { penggunaAwal = data.session?.user.id ?? null; });
    const {data}=auth.onAuthStateChange((event,session)=>{
      if(event==="SIGNED_OUT" || (session && penggunaAwal && session.user.id!==penggunaAwal)) location.reload();
    });
    const periksa = (e:PageTransitionEvent)=>{if(e.persisted) location.reload()};
    window.addEventListener("pageshow",periksa);
    return ()=>{data.subscription.unsubscribe();window.removeEventListener("pageshow",periksa)};
  },[toko]);
  if (jalur !== "/dashboard") return null;
  const tampil = keadaan && keadaan!=="nyala" && keadaan!=="dimatikan";
  return (
    <div className="mb-8 space-y-3 rounded-3xl bg-putih px-5 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link className="font-semibold text-beri underline" href="/dashboard/notifikasi">Riwayat notifikasi</Link>
        {tampil && <p className="flex items-center gap-3 font-semibold">
          <BellRing aria-hidden className="size-5 shrink-0 text-beri" />
          {TEKS[keadaan]}
        </p>}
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
  const { toko, segarToko, keadaan, sibuk, galat, nyalakan, matikan } = useNotifikasi();
  const pasang = usePasangAplikasi();
  return (
    <div className="space-y-4">
      <p>{keadaan ? TEKS[keadaan] : "Memeriksa perangkat"}</p>
      <div className="flex flex-wrap gap-3">
        {(keadaan === "mati" || keadaan === "dimatikan") && (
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
      {toko && <PreferensiPush toko={toko} segar={segarToko} />}
    </div>
  );
}
