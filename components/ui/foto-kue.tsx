import { CakeSlice } from "lucide-react";
import Image from "next/image";

export function FotoKue({ url, nama, sizes, className = "" }: { url: string | null; nama: string; sizes: string; className?: string }) {
  return (
    <div className={`relative overflow-hidden bg-lembut ${className}`}>
      {url ? (
        <Image src={url} alt={nama} fill sizes={sizes} className="object-cover" />
      ) : (
        <CakeSlice aria-hidden strokeWidth={1.25} className="absolute inset-0 m-auto size-1/3 max-h-16 text-garis-tegas" />
      )}
    </div>
  );
}
