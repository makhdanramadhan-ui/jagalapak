import Image from "next/image";
import Link from "next/link";
import logo from "@/app/icon.svg";

export function Merek({ className = "" }: { className?: string }) {
  return (
    <Link href="/" className={`inline-flex min-h-12 items-center gap-2.5 font-serif text-2xl text-toko ${className}`}>
      <Image src={logo} alt="" className="size-[1.5em]" />
      Kuelola
    </Link>
  );
}
