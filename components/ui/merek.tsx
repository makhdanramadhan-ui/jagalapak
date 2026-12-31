import Link from "next/link";

export function Merek({ className = "" }: { className?: string }) {
  return (
    <Link href="/" className={`inline-flex min-h-12 items-center font-serif text-2xl text-toko ${className}`}>
      JagaLapak
    </Link>
  );
}
