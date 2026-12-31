import Link from "next/link";
import type { ComponentProps } from "react";

const DASAR =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full text-base font-semibold transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50";

const RAGAM = {
  utama: "px-6 bg-beri text-white hover:bg-beri-tua",
  terima: "px-6 bg-pandan text-white hover:bg-[#214d35]",
  toko: "px-6 bg-toko text-white hover:brightness-110",
  garis: "border px-5 border-garis-tegas bg-putih text-tinta hover:border-beri hover:text-beri",
  bahaya: "border px-5 border-bahaya bg-putih text-bahaya hover:bg-bahaya hover:text-white",
  polos: "text-tinta underline decoration-garis-tegas underline-offset-4 hover:decoration-tinta",
};

type Ragam = { ragam?: keyof typeof RAGAM };

export function Tombol({ ragam = "utama", className = "", type = "button", ...sisa }: ComponentProps<"button"> & Ragam) {
  return <button type={type} className={`${DASAR} ${RAGAM[ragam]} ${className}`} {...sisa} />;
}

export function TautanTombol({ ragam = "utama", className = "", ...sisa }: ComponentProps<typeof Link> & Ragam) {
  return <Link className={`${DASAR} ${RAGAM[ragam]} ${className}`} {...sisa} />;
}
