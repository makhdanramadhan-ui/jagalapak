"use client";

import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState, type SubmitEvent } from "react";
import { TombolGoogle } from "@/components/tombol-google";
import { Merek } from "@/components/ui/merek";
import { Isian } from "@/components/ui/isian";
import { PesanGalat } from "@/components/ui/keadaan";
import { Tenda } from "@/components/ui/tenda";
import { Tombol } from "@/components/ui/tombol";
import { kirim } from "@/lib/klien/api";
import { supabaseBrowser } from "@/lib/klien/supabase";
import { useAksi } from "@/lib/klien/use-aksi";
import fotoKue from "@/supabase/contoh/foto/cupcake-ceri.jpg";

const PESAN_MASUK: Record<string, string> = {
  invalid_credentials: "Email atau kata sandinya belum cocok. Coba lagi.",
  over_request_rate_limit: "Terlalu sering mencoba. Tunggu sebentar, lalu coba lagi.",
};

type Props = { daftar: boolean; lanjut: string; google: boolean; galatAwal?: string };

export function FormulirAkun({ daftar, lanjut, google, galatAwal }: Props) {
  const [email, setEmail] = useState("");
  const [sandi, setSandi] = useState("");
  const [terlihat, setTerlihat] = useState(false);
  const [pakaiEmail, setPakaiEmail] = useState(false);
  const { sibuk, galat, jalankan } = useAksi();
  const tampilFormEmail = !google || (!daftar && pakaiEmail);

  function submit(e: SubmitEvent) {
    e.preventDefault();
    void jalankan(async () => {
      if (daftar) await kirim("POST", "/api/daftar", { email: email.trim(), sandi });
      else {
        const { error } = await supabaseBrowser().auth.signInWithPassword({ email: email.trim(), password: sandi });
        if (error) throw new Error(PESAN_MASUK[error.code ?? ""] ?? "Belum bisa masuk. Coba lagi sebentar lagi.");
      }
      location.assign(lanjut);
    });
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="relative h-44 lg:h-auto">
        <Image
          src={fotoKue}
          alt=""
          fill
          priority
          placeholder="blur"
          sizes="(min-width: 1024px) 50vw, 100vw"
          className="object-cover"
        />
        <Tenda className="absolute inset-x-0 top-0" />
      </div>
      <main className="mx-auto flex w-full max-w-md flex-col justify-center px-6 py-8">
        <Link
          href="/"
          className="mb-4 inline-flex min-h-12 items-center gap-2 self-start font-semibold text-beri hover:underline hover:underline-offset-4"
        >
          <ArrowLeft aria-hidden className="size-5" />
          Kembali ke halaman utama
        </Link>
        <Merek />
        <h1 className="mt-6 font-serif text-4xl tracking-[-0.015em]">{daftar ? "Buat toko Anda" : "Masuk ke toko Anda"}</h1>
        {google && (
          <div className="mt-8">
            <TombolGoogle lanjut={lanjut} />
            {!tampilFormEmail && <PesanGalat>{galatAwal}</PesanGalat>}
          </div>
        )}
        {tampilFormEmail && (
          <form onSubmit={submit} className={`space-y-5 ${google ? "mt-6 border-t border-garis pt-6" : "mt-8"}`}>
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
            <PesanGalat>{galat ?? galatAwal}</PesanGalat>
            <Tombol type="submit" disabled={sibuk} className="w-full">
              {sibuk ? "Mohon tunggu" : daftar ? "Buat toko" : "Masuk"}
            </Tombol>
          </form>
        )}
        {google && !daftar && (
          <div className="mt-4 text-center">
            <button
              type="button"
              onClick={() => setPakaiEmail((v) => !v)}
              className="inline-flex min-h-10 items-center text-sm text-redup underline underline-offset-4 hover:text-beri"
            >
              {pakaiEmail ? "Sembunyikan login email" : "Masuk akun demo"}
            </button>
          </div>
        )}
        <p className="mt-6 text-center text-redup">
          {daftar ? "Sudah punya toko? " : "Belum punya toko? "}
          <Link
            href={daftar ? "/masuk" : "/daftar"}
            className="inline-flex min-h-12 items-center font-semibold text-beri underline underline-offset-4"
          >
            {daftar ? "Masuk" : "Buat toko"}
          </Link>
        </p>
      </main>
    </div>
  );
}
