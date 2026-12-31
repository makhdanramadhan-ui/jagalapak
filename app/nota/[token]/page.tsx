import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TautanTombol } from "@/components/ui/tombol";
import { bacaNota } from "@/lib/db/publik";
import { rupiah, waktuTerima } from "@/lib/format";

export const metadata: Metadata = { title: "Nota", robots: { index: false } };

export default async function HalamanNota({ params }: PageProps<"/nota/[token]">) {
  const nota = await bacaNota((await params).token);
  if (!nota) notFound();
  const { toko } = nota;

  return (
    <main
      data-warna={toko.warna}
      className="min-h-dvh bg-toko-muda px-4 py-10 sm:py-16"
    >
      <article className="mx-auto max-w-md drop-shadow-[0_14px_22px_rgb(59_23_32/0.18)]">
        <div className="tepi-struk bg-putih px-6 py-10 sm:px-9">
          <header className="text-center">
            <h1 className="font-serif text-4xl leading-tight text-toko">{toko.nama}</h1>
            {toko.alamat && <p className="mt-2 text-redup">{toko.alamat}</p>}
            <p className="mt-4 font-semibold">Nota {nota.kode}</p>
          </header>
          <ul className="mt-6 space-y-4 border-y border-dashed border-garis-tegas py-5">
            {nota.item.map((item) => (
              <li key={item.id} className="flex justify-between gap-4">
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
            {nota.ongkir > 0 && (
              <li className="flex justify-between gap-4">
                Ongkir <span className="tabular-nums">{rupiah(nota.ongkir)}</span>
              </li>
            )}
          </ul>
          <p className="flex items-baseline justify-between py-5 text-lg font-semibold">
            Total <span className="text-3xl font-bold text-toko tabular-nums">{rupiah(nota.total)}</span>
          </p>
          <div className="rounded-2xl bg-toko-muda px-5 py-4 text-center">
            <p className="text-redup">{nota.cara_terima === "antar" ? "Diantar" : "Diambil"}</p>
            <p className="font-serif text-xl">{waktuTerima(nota)}</p>
            {nota.alamat_antar && <p className="mt-1">{nota.alamat_antar}</p>}
            {nota.cara_terima === "ambil" && toko.jam_buka && <p className="mt-1 text-redup">Buka {toko.jam_buka}</p>}
          </div>
          {nota.catatan && <p className="mt-5">Catatan: {nota.catatan}</p>}
        </div>
      </article>
      <div className="tanpa-cetak mt-8 text-center">
        <TautanTombol ragam="toko" href={`/toko/${toko.slug}/chat`}>
          Chat {toko.nama}
        </TautanTombol>
      </div>
    </main>
  );
}
