import { rupiah } from "@/lib/format";
import type { Produk } from "@/lib/tipe";

export function HargaKue({ kue: { harga, satuan }, className }: { kue: Pick<Produk, "harga" | "satuan">; className: string }) {
  return (
    <p className={`tabular-nums ${className}`}>
      {rupiah(harga)}
      {satuan && <span className="text-base font-normal text-redup"> / {satuan}</span>}
    </p>
  );
}
