import type { Ref } from "react";

export function PilihBerkas({ ref, onFoto }: { ref: Ref<HTMLInputElement>; onFoto: (foto: File) => void }) {
  return (
    <input
      ref={ref}
      type="file"
      accept="image/*"
      className="hidden"
      aria-hidden
      tabIndex={-1}
      onChange={(e) => {
        const foto = e.target.files?.[0];
        e.target.value = "";
        if (foto) onFoto(foto);
      }}
    />
  );
}
