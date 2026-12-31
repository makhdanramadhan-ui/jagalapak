"use client";

import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useState, type SubmitEvent } from "react";
import { Merek } from "@/components/ui/merek";
import { Isian } from "@/components/ui/isian";
import { PesanGalat } from "@/components/ui/keadaan";
import { Tombol } from "@/components/ui/tombol";
import { kirim } from "@/lib/klien/api";
import { supabaseBrowser } from "@/lib/klien/supabase";
import { useAksi } from "@/lib/klien/use-aksi";

const PESAN_MASUK: Record<string, string> = {
  invalid_credentials: "Email atau kata sandinya belum cocok. Coba lagi, Kak.",
  over_request_rate_limit: "Terlalu sering mencoba. Tunggu sebentar, lalu coba lagi.",
};

export function FormulirAkun({ daftar, lanjut }: { daftar: boolean; lanjut: string }) {
  const [email, setEmail] = useState("");
  const [sandi, setSandi] = useState("");
  const [terlihat, setTerlihat] = useState(false);
  const { sibuk, galat, jalankan } = useAksi();

  function submit(e: SubmitEvent) {
    e.preventDefault();
    void jalankan(async () => {
      if (daftar) await kirim("POST", "/api/daftar", { email: email.trim(), sandi });
      const { error } = await supabaseBrowser().auth.signInWithPassword({ email: email.trim(), password: sandi });
      if (error) throw new Error(PESAN_MASUK[error.code ?? ""] ?? "Belum bisa masuk. Coba lagi sebentar lagi, Kak.");
      location.assign(lanjut);
    });
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-6 py-6">
      <Merek />
      <div className="my-auto py-12">
        <h1 className="font-serif text-4xl font-medium tracking-[-0.02em]">
          {daftar ? "Buat toko Kakak" : "Masuk ke toko"}
        </h1>
        <form onSubmit={submit} className="mt-8 space-y-5">
          <Isian
            label="Email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Isian
            label={daftar ? "Kata sandi, minimal 8 huruf atau angka" : "Kata sandi"}
            type={terlihat ? "text" : "password"}
            autoComplete={daftar ? "new-password" : "current-password"}
            minLength={daftar ? 8 : undefined}
            maxLength={72}
            required
            value={sandi}
            onChange={(e) => setSandi(e.target.value)}
            akhir={
              <button
                type="button"
                aria-label={terlihat ? "Sembunyikan kata sandi" : "Lihat kata sandi"}
                onClick={() => setTerlihat(!terlihat)}
                className="grid size-12 place-items-center text-redup hover:text-tinta"
              >
                {terlihat ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
              </button>
            }
          />
          <PesanGalat>{galat}</PesanGalat>
          <Tombol type="submit" disabled={sibuk} className="w-full">
            {sibuk ? "Sebentar ya" : daftar ? "Buat toko" : "Masuk"}
          </Tombol>
        </form>
        <p className="mt-6 text-center text-redup">
          {daftar ? "Sudah punya toko? " : "Belum punya toko? "}
          <Link
            href={daftar ? "/masuk" : "/daftar"}
            className="inline-flex min-h-12 items-center font-semibold text-tinta underline underline-offset-4"
          >
            {daftar ? "Masuk" : "Buat toko"}
          </Link>
        </p>
      </div>
    </main>
  );
}
