"use client";

import { useEffect } from "react";
import { useSWRConfig } from "swr";
import { supabaseBrowser } from "./supabase";

export function usePesananLangsung(tokoId: string | undefined) {
  const { mutate } = useSWRConfig();
  useEffect(() => {
    if (!tokoId) return;
    const klien = supabaseBrowser();
    const segarkan = () =>
      void mutate((kunci) => typeof kunci === "string" && /^\/api\/(pesanan|percakapan)/.test(kunci));
    const saluran = klien.channel(`toko-${tokoId}`);
    for (const table of ["pesanan", "pelanggan"]) {
      saluran.on("postgres_changes", { event: "*", schema: "public", table, filter: `toko_id=eq.${tokoId}` }, segarkan);
    }
    void klien.auth.getSession().then(() => saluran.subscribe());
    return () => void klien.removeChannel(saluran);
  }, [tokoId, mutate]);
}
