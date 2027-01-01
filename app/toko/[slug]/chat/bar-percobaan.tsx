"use client";

import { useSWRConfig } from "swr";
import { PesanGalat } from "@/components/ui/keadaan";
import { kirim } from "@/lib/klien/api";
import { useAksi } from "@/lib/klien/use-aksi";

export function BarPercobaan({ slug, onSelesai }: { slug: string; onSelesai: () => void }) {
  const { mutate } = useSWRConfig();
  const { sibuk, galat, jalankan } = useAksi();

  const akhiri = () =>
    jalankan(async () => {
      const alamat = `/api/toko/${slug}/chat`;
      await kirim("DELETE", alamat);
      await mutate(alamat, [], { revalidate: false });
      onSelesai();
    });

  return (
    <div className="bg-mentega px-4">
      <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-x-4">
        <p className="py-2">Anda mencoba jadi pembeli</p>
        <button
          type="button"
          disabled={sibuk}
          onClick={() => void akhiri()}
          className="inline-flex min-h-12 items-center font-semibold underline underline-offset-4 disabled:opacity-60"
        >
          Selesai mencoba
        </button>
      </div>
      <PesanGalat>{galat}</PesanGalat>
    </div>
  );
}
