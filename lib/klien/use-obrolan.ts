import { useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import type { KunciLangkah, Pendampingan } from "@/lib/tipe";
import { api, kirim } from "./api";
import { useAksi } from "./use-aksi";

const ALAMAT = "/api/pendamping";

export function useObrolan(aktif = true) {
  const { data, error, mutate } = useSWR(aktif ? ALAMAT : null, api<Pendampingan>);
  const { mutate: segarkan } = useSWRConfig();
  const [terkirim, setTerkirim] = useState<string | null>(null);
  const { sibuk, galat, jalankan } = useAksi();

  function kirimPesan(pesan: string, fokusLangkah?: KunciLangkah | null) {
    setTerkirim(pesan);
    void jalankan(async () => {
      try {
        await mutate(
          await kirim<Pendampingan>("POST", ALAMAT, { pesan, ...(fokusLangkah ? { fokusLangkah } : {}) }),
          { revalidate: false },
        );
        void segarkan((kunci) => kunci !== ALAMAT);
      } finally {
        setTerkirim(null);
      }
    });
  }

  function ulangSemua() {
    void jalankan(async () => {
      await mutate(await kirim<Pendampingan>("DELETE", ALAMAT), { revalidate: false });
      void segarkan((kunci) => kunci !== ALAMAT);
    });
  }

  function mundurKe(langkah: KunciLangkah) {
    void jalankan(async () => {
      await mutate(await kirim<Pendampingan>("PATCH", ALAMAT, { langkah }), { revalidate: false });
      void segarkan((kunci) => kunci !== ALAMAT);
    });
  }

  return { data, error, mutate, terkirim, sibuk, galat, kirimPesan, ulangSemua, mundurKe };
}
