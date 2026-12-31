import { useId, type ComponentProps, type ReactNode } from "react";

const KOTAK =
  "w-full rounded-xl border border-garis-tegas bg-putih px-4 text-base text-tinta placeholder:text-redup focus:border-toko focus:outline-2 focus:outline-offset-0 focus:outline-toko";

type Berlabel = { label: string; akhir?: ReactNode };

export function Isian({ label, akhir, className = "", ...sisa }: ComponentProps<"input"> & Berlabel) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block font-medium">
        {label}
      </label>
      <div className="relative">
        <input id={id} className={`${KOTAK} min-h-12 ${akhir ? "pr-14" : ""}`} {...sisa} />
        {akhir && <div className="absolute inset-y-0 right-0 flex items-center">{akhir}</div>}
      </div>
    </div>
  );
}

export function IsianPanjang({ label, className = "", ...sisa }: ComponentProps<"textarea"> & Berlabel) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block font-medium">
        {label}
      </label>
      <textarea id={id} rows={3} className={`${KOTAK} py-3`} {...sisa} />
    </div>
  );
}

export function IsianPilih({ label, className = "", ...sisa }: ComponentProps<"select"> & Berlabel) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block font-medium">
        {label}
      </label>
      <select id={id} className={`${KOTAK} min-h-12`} {...sisa} />
    </div>
  );
}

type Opsi<T extends string> = { nilai: T; teks: string };

export function PilihSatu<T extends string>({
  label,
  nama,
  opsi,
  nilai,
  onPilih,
}: {
  label: string;
  nama: string;
  opsi: Opsi<T>[];
  nilai: T;
  onPilih: (nilai: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 font-medium">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {opsi.map((o) => (
          <label
            key={o.nilai}
            className="flex min-h-12 cursor-pointer items-center rounded-full border border-garis-tegas bg-putih px-5 has-checked:border-toko has-checked:bg-toko has-checked:font-semibold has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-toko"
          >
            <input
              type="radio"
              name={nama}
              value={o.nilai}
              checked={o.nilai === nilai}
              onChange={() => onPilih(o.nilai)}
              className="sr-only"
            />
            {o.teks}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
