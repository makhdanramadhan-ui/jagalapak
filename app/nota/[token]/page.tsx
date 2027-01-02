import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LabelStatus } from "@/components/label-status";
import { bacaNota } from "@/lib/db/publik";
import { rupiah, waktuTerima } from "@/lib/format";
import { gayaWarna } from "@/lib/warna";
import { AksiNota } from "./aksi-nota";

export const metadata: Metadata = { title: "Nota", robots: { index: false } };

export default async function HalamanNota({ params }: PageProps<"/nota/[token]">) {
  const token = (await params).token;
  const nota = await bacaNota(token);
  if (!nota) notFound();
  const { toko } = nota;

  const namaToko = toko.nama ?? "Toko kue";
  const ringkasan = [
    `Nota ${nota.kode} — ${namaToko}`,
    ...nota.item.map((i) => `• ${i.jumlah}× ${i.nama_produk}: ${rupiah(i.harga_satuan * i.jumlah)}`),
    ...(nota.ongkir > 0 ? [`Ongkir: ${rupiah(nota.ongkir)}`] : []),
    `Total: ${rupiah(nota.total)}`,
    `${nota.cara_terima === "antar" ? "Diantar" : "Diambil"}: ${waktuTerima(nota)}`,
    ...(nota.catatan ? [`Catatan: ${nota.catatan}`] : []),
  ].join("\n");

  return (
    <main data-warna={toko.warna} style={gayaWarna(toko.warna)} className="min-h-dvh bg-toko-muda px-4 py-10 sm:py-16">
      <article className="mx-auto max-w-md drop-shadow-[0_14px_22px_rgb(59_23_32/0.18)]">
        <div className="tepi-struk bg-putih px-6 py-10 sm:px-9">
          <header className="text-center">
            <h1 className="font-serif text-4xl leading-tight text-toko">{namaToko}</h1>
            {toko.alamat && <p className="mt-2 text-redup">{toko.alamat}</p>}
            <div className="mt-4 flex items-center justify-center gap-2">
              <p className="font-semibold">Nota {nota.kode}</p>
              <LabelStatus status={nota.status} />
            </div>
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
          {nota.refund && nota.refund.length > 0 && (
            <div className="mb-5 space-y-2 rounded-2xl border border-garis-tegas p-4 text-sm">
              <p className="font-semibold">Status pengembalian dana</p>
              {nota.refund.map((r) => (
                <p key={r.id} className="flex justify-between gap-2">
                  <span>
                    {r.status === "tercatat"
                      ? "Sudah ditransfer"
                      : r.status === "dibatalkan"
                        ? "Dibatalkan"
                        : "Menunggu transfer"}
                  </span>
                  <span className="font-semibold tabular-nums">{rupiah(r.nominal)}</span>
                </p>
              ))}
            </div>
          )}
          <div className="rounded-2xl bg-toko-muda px-5 py-4 text-center">
            <p className="text-redup">{nota.cara_terima === "antar" ? "Diantar" : "Diambil"}</p>
            <p className="font-serif text-xl">{waktuTerima(nota)}</p>
            {nota.alamat_antar && <p className="mt-1">{nota.alamat_antar}</p>}
            {nota.cara_terima === "ambil" && toko.jam_buka && <p className="mt-1 text-redup">Buka {toko.jam_buka}</p>}
          </div>
          {nota.catatan && <p className="mt-5">Catatan: {nota.catatan}</p>}
        </div>
      </article>
      <AksiNota slug={toko.slug} namaToko={namaToko} ringkasan={ringkasan} pdfUrl={`/nota/${encodeURIComponent(token)}/pdf`} />
    </main>
  );
}
