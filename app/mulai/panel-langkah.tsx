"use client";

import useSWR from "swr";
import { FotoKue } from "@/components/ui/foto-kue";
import { TautanTombol } from "@/components/ui/tombol";
import { TombolFoto, TombolQris } from "@/components/ui/tombol-foto";
import { api } from "@/lib/klien/api";
import type { Kemajuan, Produk, Toko } from "@/lib/tipe";

function PanelFoto({ onBerubah, onLengkap }: { onBerubah: () => Promise<unknown>; onLengkap: () => void }) {
  const { data, mutate } = useSWR("/api/produk", api<Produk[]>);
  const tanpaFoto = (produk: Produk[] = []) => produk.filter((p) => p.aktif && !p.foto_url);

  async function selesai() {
    if (tanpaFoto(await mutate()).length === 0) onLengkap();
    else await onBerubah();
  }

  return (
    <ul className="max-h-60 divide-y divide-garis overflow-y-auto rounded-2xl bg-lembut px-4">
      {tanpaFoto(data).map((p) => (
        <li key={p.id} className="flex items-center gap-3 py-3">
          <FotoKue url={null} nama={p.nama} sizes="56px" className="size-14 shrink-0 rounded-xl" />
          <p className="min-w-0 flex-1 truncate font-semibold">{p.nama}</p>
          <TombolFoto kue={p} onSelesai={selesai} />
        </li>
      ))}
    </ul>
  );
}

function PanelCoba() {
  const { data } = useSWR("/api/toko-saya", api<Toko>);
  if (!data?.slug) return null;
  return (
    <TautanTombol href={`/toko/${data.slug}/chat`} className="w-full">
      Coba jadi pembeli
    </TautanTombol>
  );
}

type Props = {
  kemajuan: Kemajuan;
  membahasFoto: boolean;
  menungguQris: boolean;
  onBerubah: () => Promise<unknown>;
  onFotoLengkap: () => void;
  onQrisTerpasang: () => void;
};

export function PanelLangkah({ kemajuan, membahasFoto, menungguQris, onBerubah, onFotoLengkap, onQrisTerpasang }: Props) {
  if (menungguQris || kemajuan.berikutnya === "bayar") {
    return <TombolQris terpasang={false} className="w-full" onSelesai={onQrisTerpasang} />;
  }
  if (kemajuan.berikutnya === "foto") {
    return membahasFoto ? <PanelFoto onBerubah={onBerubah} onLengkap={onFotoLengkap} /> : null;
  }
  if (kemajuan.berikutnya === "coba") return <PanelCoba />;
  if (kemajuan.berikutnya === null) {
    return (
      <TautanTombol href="/mulai/periksa" className="w-full">
        Periksa dan buka toko
      </TautanTombol>
    );
  }
  return null;
}
