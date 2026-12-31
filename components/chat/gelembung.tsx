import type { ReactNode } from "react";

export function Gelembung({ milikSaya, waktu, children }: { milikSaya: boolean; waktu?: string; children: ReactNode }) {
  return (
    <div className={`muncul flex ${milikSaya ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[85%] rounded-2xl px-4 py-2.5 sm:max-w-[75%] ${
          milikSaya ? "rounded-br-sm bg-toko text-white" : "rounded-bl-sm bg-putih shadow-[0_1px_3px_rgb(59_23_32/0.12)]"
        }`}
      >
        <div className="wrap-anywhere whitespace-pre-line">{children}</div>
        {waktu && (
          <time className={`mt-1 block text-right text-xs tabular-nums ${milikSaya ? "text-white/85" : "text-redup"}`}>
            {waktu}
          </time>
        )}
      </div>
    </div>
  );
}

export function SedangMengetik() {
  return (
    <div className="flex justify-start" role="status" aria-label="Sedang mengetik">
      <div className="flex h-11 items-center gap-1.5 rounded-2xl rounded-bl-sm bg-putih px-4 shadow-[0_1px_3px_rgb(59_23_32/0.12)]">
        {[0, 150, 300].map((jeda) => (
          <span key={jeda} className="titik-ketik size-2 rounded-full bg-redup" style={{ animationDelay: `${jeda}ms` }} />
        ))}
      </div>
    </div>
  );
}
