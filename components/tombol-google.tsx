"use client";

import { Tombol } from "@/components/ui/tombol";
import { PesanGalat } from "@/components/ui/keadaan";
import { supabaseBrowser } from "@/lib/klien/supabase";
import { useAksi } from "@/lib/klien/use-aksi";

function LogoGoogle() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-5">
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.5 5.5 0 0 1-2.4 3.600v3h3.900c2.3-2.1 3.5-5.2 3.5-8.800z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.900l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.300v3.100A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.3 14.300a7.2 7.2 0 0 1 0-4.600V6.600H1.300a12 12 0 0 0 0 10.800l4-3.100z" />
      <path fill="#EA4335" d="M12 4.700c1.8 0 3.3.6 4.6 1.800L20 3.100A12 12 0 0 0 1.3 6.600l4 3.100c.9-2.9 3.6-5 6.7-5z" />
    </svg>
  );
}

export function TombolGoogle({ lanjut }: { lanjut: string }) {
  const { sibuk, galat, jalankan } = useAksi();
  return (
    <div className="space-y-3">
      <Tombol
        ragam="garis"
        disabled={sibuk}
        className="w-full"
        onClick={() =>
          void jalankan(async () => {
            const { error } = await supabaseBrowser().auth.signInWithOAuth({
              provider: "google",
              options: { redirectTo: `${location.origin}/api/masuk/google?lanjut=${encodeURIComponent(lanjut)}` },
            });
            if (error) throw new Error("Belum bisa membuka Google. Coba lagi sebentar lagi.");
          })
        }
      >
        <LogoGoogle />
        Lanjutkan dengan Google
      </Tombol>
      <PesanGalat>{galat}</PesanGalat>
    </div>
  );
}
