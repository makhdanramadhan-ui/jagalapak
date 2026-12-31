import Image from "next/image";
import { LabelBayar } from "@/components/label-status";
import { waktuRingkas } from "@/lib/format";
import type { PesananDetail } from "@/lib/tipe";

export function BuktiPembayaran({ bukti }: Pick<PesananDetail, "bukti">) {
  const utama = bukti.find((b) => b.status !== "tidak_cocok") ?? bukti[0];
  return (
    <section aria-label="Pembayaran" className="mb-5 rounded-2xl bg-lembut p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Pembayaran</h2>
        <LabelBayar bukti={bukti} />
      </div>
      {utama && (
        <div className="mt-4 flex gap-4">
          {utama.foto_url && (
            <a href={utama.foto_url} target="_blank" rel="noreferrer" className="shrink-0">
              <Image
                src={utama.foto_url}
                alt="Bukti pembayaran dari pembeli"
                width={112}
                height={160}
                unoptimized
                className="h-40 w-28 rounded-xl bg-putih object-cover object-top"
              />
            </a>
          )}
          <ul className="space-y-1">
            {utama.temuan.map((t) => (
              <li key={t}>{t}</li>
            ))}
            <li className="text-redup">Dikirim {waktuRingkas(utama.dibuat_pada)}</li>
          </ul>
        </div>
      )}
    </section>
  );
}
