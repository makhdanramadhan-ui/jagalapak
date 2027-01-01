import { CakeSlice } from "lucide-react";
import Image from "next/image";

export function FotoKue({ url, nama, sizes, className = "" }: { url: string | null; nama: string; sizes: string; className?: string }) {
  return (
    <div className={`relative overflow-hidden bg-lembut ${className}`}>
      {url ? (
        <Image
          src={url}
          alt={nama}
          fill
          sizes={sizes}
          className="object-cover"
          unoptimized={process.env.NEXT_PUBLIC_SUPABASE_URL === "http://127.0.0.1:54321" &&
            url.startsWith("http://127.0.0.1:54321/storage/v1/object/public/foto/")}
        />
      ) : (
        <CakeSlice aria-hidden strokeWidth={1.25} className="absolute inset-0 m-auto size-1/3 max-h-16 text-beri/50" />
      )}
    </div>
  );
}
