"use client";

import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import { PesanGalat } from "@/components/ui/keadaan";
import { Tombol } from "@/components/ui/tombol";
import { api, kirim } from "@/lib/klien/api";
import { useAksi } from "@/lib/klien/use-aksi";

type Kabar = {
  id: string;
  kategori: string;
  pesanan_id: string | null;
  pelanggan_id: string | null;
  dibuat_pada: string;
  dibaca_pada: string | null;
  perlu_tindakan: boolean;
  selesai_pada: string | null;
};
type Halaman = { item: Kabar[]; cursor_berikutnya: string | null };

export default function Notifikasi() {
  const [filter,setFilter] = useState("semua");
  const [cursor,setCursor] = useState("");
  const { data, error, mutate } = useSWR("/api/notifikasi?" + new URLSearchParams({filter,cursor}),api<Halaman>);
  const { sibuk, galat, jalankan } = useAksi();

  return <section className="space-y-5">
    <h1 className="text-3xl font-bold">Riwayat notifikasi</h1>
    <label className="flex items-center gap-3">
      Tampilkan
      <select className="rounded-xl bg-putih p-3" value={filter}
        onChange={e=>{setCursor("");setFilter(e.target.value)}}>
        <option value="semua">Semua</option>
        <option value="belum_dibaca">Belum dibaca</option>
        <option value="perlu_tindakan">Perlu tindakan</option>
      </select>
    </label>
    <PesanGalat>{error?"Riwayat belum bisa dimuat. Coba lagi.":galat}</PesanGalat>
    {!error && !data && <p>Memuat riwayat…</p>}
    {!error && data?.item.length===0 && <p>Belum ada notifikasi di sini.</p>}
    {!error && data?.item.map(n=>{
      const jangkar = /refund/i.test(n.kategori) ? "#refund" : /(bukti|sengketa)/i.test(n.kategori) ? "#bukti" : "";
      const tujuan=n.pesanan_id?"/dashboard/pesanan/"+n.pesanan_id+jangkar:
        n.pelanggan_id?"/dashboard/chat?pelanggan="+n.pelanggan_id:null;
      return <article key={n.id} className="space-y-2 rounded-3xl bg-putih p-5">
        <p className="font-semibold first-letter:uppercase">{n.kategori.replaceAll("_"," ")}</p>
        <time className="text-sm text-redup" dateTime={n.dibuat_pada}>{new Date(n.dibuat_pada).toLocaleString("id-ID")}</time>
        {n.perlu_tindakan && !n.selesai_pada && <p className="font-semibold text-beri">Perlu tindakan</p>}
        {n.perlu_tindakan && n.selesai_pada && <p className="text-sm font-medium text-pandan">Sudah ditindaklanjuti</p>}
        <div className="flex flex-wrap items-center gap-4">
          {tujuan && <Link href={tujuan} className="font-semibold underline">Buka {n.pesanan_id?"pesanan":"percakapan"}</Link>}
          {!n.dibaca_pada && <Tombol ragam="garis" disabled={sibuk} onClick={()=>void jalankan(async()=>{
            await kirim("POST","/api/notifikasi/"+n.id+"/baca");
            await mutate();
          })}>Tandai dibaca</Tombol>}
        </div>
      </article>
    })}
    <div className="flex gap-3">
      {cursor && <Tombol ragam="garis" onClick={()=>setCursor("")}>Terbaru</Tombol>}
      {data?.cursor_berikutnya && <Tombol onClick={()=>setCursor(data.cursor_berikutnya!)}>Lebih lama</Tombol>}
    </div>
  </section>;
}
