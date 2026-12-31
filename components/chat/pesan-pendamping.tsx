import { Check } from "lucide-react";
import { jam } from "@/lib/format";
import type { PesanPendamping } from "@/lib/tipe";
import { Gelembung } from "./gelembung";

export function GelembungPendamping({ pesan }: { pesan: PesanPendamping }) {
  return (
    <div className="space-y-2">
      {pesan.tersimpan.length > 0 && (
        <ul className="muncul space-y-1 rounded-2xl bg-pandan-muda px-4 py-3 text-pandan">
          {pesan.tersimpan.map((isi) => (
            <li key={isi} className="flex gap-2 font-medium">
              <Check aria-hidden className="mt-0.5 size-5 shrink-0" />
              Tersimpan: {isi}
            </li>
          ))}
        </ul>
      )}
      <Gelembung milikSaya={pesan.dari === "penjual"} waktu={jam(pesan.dibuat_pada)}>
        {pesan.isi}
      </Gelembung>
    </div>
  );
}
