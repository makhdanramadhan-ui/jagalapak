import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LabelStatus } from "@/components/label-status";
import { TautanTombol } from "@/components/ui/tombol";
import { bacaLacak } from "@/lib/db/publik";
import { rupiah, tulisJam } from "@/lib/format";
import { gayaWarna } from "@/lib/warna";

export const metadata: Metadata = { title: "Lacak pesanan", robots: { index: false } };

export default async function HalamanLacak({ params }: { params: Promise<{ token: string }> }) {
  const lacak = await bacaLacak((await params).token);
  if (!lacak) notFound();

  const namaToko = lacak.toko.nama ?? "Toko kue";
  const waktu = `${lacak.tanggal_ambil}${lacak.jam_ambil ? ` ${tulisJam(lacak.jam_ambil)}` : ""}`;

  return (
    <main data-warna={lacak.toko.warna} style={gayaWarna(lacak.toko.warna)} className="min-h-dvh bg-toko-muda px-4 py-10 sm:py-16">
      <article className="mx-auto max-w-md rounded-3xl bg-putih px-6 py-8 shadow-sm sm:px-9">
        <header className="text-center">
          <h1 className="font-serif text-3xl text-toko">{namaToko}</h1>
          {lacak.toko.alamat && <p className="mt-1 text-sm text-redup">{lacak.toko.alamat}</p>}
          <div className="mt-4 flex items-center justify-center gap-2">
            <p className="font-semibold">Pesanan {lacak.kode}</p>
            <LabelStatus status={lacak.status} />
          </div>
        </header>

        <div className="mt-6 rounded-2xl bg-toko-muda px-5 py-4 text-center">
          <p className="text-sm text-redup">{lacak.cara_terima === "antar" ? "Diantar" : "Diambil di toko"}</p>
          <p className="font-serif text-xl">{waktu}</p>
          {lacak.cara_terima === "ambil" && lacak.toko.jam_buka && <p className="mt-1 text-sm text-redup">Buka {lacak.toko.jam_buka}</p>}
        </div>

        <ul className="mt-6 space-y-3 border-y border-dashed border-garis-tegas py-5">
          {lacak.item.map((item, idx) => (
            <li key={`${item.nama_produk}-${idx}`} className="flex justify-between gap-4">
              <div>
                <p className="font-semibold">
                  {item.jumlah} × {item.nama_produk}
                </p>
                {Object.entries(item.detail ?? {}).map(([nama, isi]) => (
                  <p key={nama} className="text-sm text-redup first-letter:uppercase">
                    {nama}: {isi}
                  </p>
                ))}
              </div>
              <p className="shrink-0 tabular-nums">{rupiah(item.harga_satuan * item.jumlah)}</p>
            </li>
          ))}
          {lacak.ongkir > 0 && (
            <li className="flex justify-between gap-4">
              Ongkir <span className="tabular-nums">{rupiah(lacak.ongkir)}</span>
            </li>
          )}
        </ul>

        <p className="flex items-baseline justify-between py-5 text-lg font-semibold">
          Total <span className="text-2xl font-bold text-toko tabular-nums">{rupiah(lacak.total)}</span>
        </p>

        {lacak.token_nota && (
          <div className="flex flex-wrap gap-3">
            <TautanTombol ragam="toko" href={`/nota/${encodeURIComponent(lacak.token_nota)}`} className="flex-1">
              Buka nota digital
            </TautanTombol>
            <TautanTombol ragam="garis" href={`/nota/${encodeURIComponent(lacak.token_nota)}/pdf`} className="flex-1">
              Unduh PDF
            </TautanTombol>
          </div>
        )}
      </article>
    </main>
  );
}
