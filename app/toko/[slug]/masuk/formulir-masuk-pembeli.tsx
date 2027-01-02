"use client";

import { CheckCircle2, LogOut, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Isian } from "@/components/ui/isian";
import { PesanGalat } from "@/components/ui/keadaan";
import { TautanTombol, Tombol } from "@/components/ui/tombol";
import { kirim, pesanGalat } from "@/lib/klien/api";
import { supabaseBrowser } from "@/lib/klien/supabase";
import type { AkunPembeli } from "@/lib/tipe";

type Props = {
  slug: string;
  namaToko: string;
  lanjut: string;
  tgKode: string | null;
  penggunaAwal: { id: string; email: string; nama: string } | null;
  akunAwal: AkunPembeli | null;
};

export function FormulirMasukPembeli({ slug, namaToko, lanjut, tgKode, penggunaAwal, akunAwal }: Props) {
  const router = useRouter();
  const [akun, setAkun] = useState<AkunPembeli | null>(akunAwal);
  const [username, setUsername] = useState(() => {
    const dasar = (penggunaAwal?.email.split("@")[0] ?? penggunaAwal?.nama ?? "")
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "");
    return dasar.length >= 3 ? dasar.slice(0, 20) : "";
  });
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [tgSelesai, setTgSelesai] = useState(false);

  useEffect(() => {
    if (!akun || !tgKode || tgSelesai) return;
    let aktif = true;
    void kirim<{ username: string }>("POST", "/api/pembeli/taut-telegram", { kode: tgKode })
      .then(() => {
        if (aktif) setTgSelesai(true);
      })
      .catch((g) => {
        if (aktif) setGalat(pesanGalat(g));
      });
    return () => {
      aktif = false;
    };
  }, [akun, tgKode, tgSelesai]);

  async function masukGoogle() {
    setSibuk(true);
    setGalat(null);
    try {
      const kembali = new URL(`/toko/${slug}/masuk`, window.location.origin);
      kembali.searchParams.set("lanjut", lanjut);
      if (tgKode) kembali.searchParams.set("tg", tgKode);
      const { error } = await supabaseBrowser().auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/api/masuk/google?lanjut=${encodeURIComponent(
            kembali.pathname + kembali.search,
          )}`,
        },
      });
      if (error) setGalat(error.message);
    } catch (g) {
      setGalat(pesanGalat(g));
    } finally {
      setSibuk(false);
    }
  }

  async function simpanUsername(e: React.FormEvent) {
    e.preventDefault();
    setSibuk(true);
    setGalat(null);
    try {
      const hasil = await kirim<{ akun: AkunPembeli }>("POST", "/api/pembeli/akun", { username });
      setAkun(hasil.akun);
      if (!tgKode) {
        router.replace(lanjut);
        router.refresh();
      }
    } catch (g) {
      setGalat(pesanGalat(g));
    } finally {
      setSibuk(false);
    }
  }

  async function keluar() {
    setSibuk(true);
    await kirim("DELETE", "/api/pembeli/akun").catch(() => {});
    router.refresh();
    window.location.reload();
  }

  if (akun && tgSelesai) {
    return (
      <div className="space-y-4 rounded-3xl bg-putih p-6 text-center shadow-sm">
        <CheckCircle2 aria-hidden className="mx-auto size-12 text-pandan" />
        <h2 className="font-serif text-2xl text-tinta">Telegram Terhubung</h2>
        <p className="text-sm text-redup">
          Akun <span className="font-semibold text-tinta">@{akun.username}</span> sudah terverifikasi untuk{" "}
          <span className="font-semibold text-tinta">{namaToko}</span>. Silakan kembali ke Telegram untuk melanjutkan
          pesanan, atau pantau pesanan di web.
        </p>
        <div className="flex flex-col gap-2 pt-2">
          <TautanTombol ragam="toko" href={`/toko/${slug}/pesanan-saya`} className="w-full">
            Lihat Pesanan Saya
          </TautanTombol>
          <TautanTombol ragam="garis" href={`/toko/${slug}`} className="w-full">
            Kembali ke Katalog
          </TautanTombol>
        </div>
      </div>
    );
  }

  if (akun && tgKode && !tgSelesai) {
    return (
      <div className="space-y-4 rounded-3xl bg-putih p-6 text-center shadow-sm">
        <h2 className="font-serif text-2xl text-tinta">Menghubungkan Telegram</h2>
        {galat ? (
          <>
            <PesanGalat>{galat}</PesanGalat>
            <TautanTombol ragam="garis" href={`/toko/${slug}`} className="w-full">
              Kembali ke Katalog
            </TautanTombol>
          </>
        ) : (
          <p className="text-sm text-redup">
            Sebentar ya, menghubungkan Telegram ke akun <span className="font-semibold text-tinta">@{akun.username}</span>...
          </p>
        )}
      </div>
    );
  }

  if (akun && !tgKode) {
    return (
      <div className="space-y-4 rounded-3xl bg-putih p-6 text-center shadow-sm">
        <p className="text-sm text-redup">
          Masuk sebagai <span className="font-semibold text-tinta">@{akun.username}</span> ({akun.email})
        </p>
        <div className="flex flex-col gap-2">
          <TautanTombol ragam="toko" href={lanjut} className="w-full">
            Lanjutkan
          </TautanTombol>
          <Tombol ragam="garis" disabled={sibuk} onClick={() => void keluar()} className="w-full">
            <LogOut aria-hidden className="size-4" />
            Ganti akun Google
          </Tombol>
        </div>
      </div>
    );
  }

  if (penggunaAwal && !akun) {
    return (
      <form onSubmit={(e) => void simpanUsername(e)} className="space-y-4 rounded-3xl bg-putih p-6 shadow-sm">
        <div className="space-y-1">
          <h2 className="font-serif text-2xl text-tinta">Buat username unik</h2>
          <p className="text-sm text-redup">
            Masuk sebagai <span className="font-semibold text-tinta">{penggunaAwal.email}</span>. Pilih username sekali
            saja untuk identitas pesanan di web dan Telegram.
          </p>
        </div>
        <PesanGalat>{galat}</PesanGalat>
        <Isian
          label="Username"
          placeholder="contoh: armax_06"
          value={username}
          onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
          minLength={3}
          maxLength={24}
          required
        />
        <p className="text-xs text-redup">3–24 karakter: huruf kecil, angka, atau garis bawah (_).</p>
        <Tombol ragam="toko" type="submit" disabled={sibuk || username.length < 3} className="w-full">
          {sibuk ? "Menyimpan..." : "Simpan & Lanjutkan"}
        </Tombol>
      </form>
    );
  }

  return (
    <div className="space-y-5 rounded-3xl bg-putih p-6 shadow-sm">
      <div className="space-y-1.5 text-center">
        <ShieldCheck aria-hidden className="mx-auto size-10 text-toko" />
        <h2 className="font-serif text-2xl text-tinta">Masuk ke {namaToko}</h2>
        <p className="text-sm text-redup">
          {tgKode
            ? "Masuk dengan akun Google untuk menghubungkan chat Telegram Anda ke akun pembeli."
            : "Masuk dengan Google agar riwayat pesanan, status, pembatalan, dan refund tercatat rapi di akun Anda."}
        </p>
      </div>
      <PesanGalat>{galat}</PesanGalat>
      <Tombol ragam="toko" disabled={sibuk} onClick={() => void masukGoogle()} className="w-full">
        {sibuk ? "Mengarahkan ke Google..." : "Lanjutkan dengan Google"}
      </Tombol>
      <p className="text-center text-xs text-redup">
        <Link href={`/toko/${slug}`} className="underline hover:text-toko">
          Kembali lihat katalog {namaToko}
        </Link>
      </p>
    </div>
  );
}
