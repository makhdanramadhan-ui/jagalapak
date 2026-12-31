import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TautanTombol } from "@/components/ui/tombol";
import { bacaNota } from "@/lib/db/publik";
import { rupiah, tanggalPanjang } from "@/lib/format";

export const metadata: Metadata = { title: "Nota", robots: { index: false } };

export default async function HalamanNota({ params }: PageProps<"/nota/[token]">) {
  const nota = await bacaNota((await params).token);
  if (!nota) notFound();
  const { toko } = nota;

  return (
    <main data-warna={toko.warna} className="mx-auto max-w-lg px-4 py-8 sm:py-14">
      <article className="border border-garis bg-putih">
        <header className="bg-toko px-6 py-8 text-white">
          <h1 className="font-serif text-4xl font-medium tracking-[-0.02em]">{toko.nama}</h1>
          <p className="mt-2 text-white/90">Nota {nota.kode}</p>
        </header>
        <div className="px-6 py-6">
          <p className="text-redup">Diambil</p>
          <p className="mt-1 font-serif text-2xl">{tanggalPanjang(nota.tanggal_ambil)}</p>
          {(toko.alamat || toko.jam_buka) && (
            <p className="mt-2 text-redup">{[toko.alamat, toko.jam_buka].filter(Boolean).join(" · ")}</p>
          )}
          <ul className="mt-6 divide-y divide-garis border-y border-garis">
            {nota.item.map((item) => (
              <li key={item.id} className="flex justify-between gap-4 py-4">
                <div>
                  <p className="font-semibold">
                    {item.jumlah} × {item.nama_produk}
                  </p>
                  {Object.entries(item.detail).map(([nama, isi]) => (
                    <p key={nama} className="text-redup first-letter:uppercase">
                      {nama}: {isi}
                    </p>
                  ))}
                </div>
                <p className="shrink-0 tabular-nums">{rupiah(item.harga_satuan * item.jumlah)}</p>
              </li>
            ))}
          </ul>
          <p className="flex items-baseline justify-between py-5 text-xl font-semibold">
            Total <span className="tabular-nums">{rupiah(nota.total)}</span>
          </p>
          {nota.catatan && <p className="border-t border-garis pt-4">Catatan: {nota.catatan}</p>}
        </div>
      </article>
      <div className="tanpa-cetak mt-6 text-center">
        <TautanTombol ragam="garis" href={`/toko/${toko.slug}/chat`}>
          Chat {toko.nama}
        </TautanTombol>
      </div>
    </main>
  );
}
