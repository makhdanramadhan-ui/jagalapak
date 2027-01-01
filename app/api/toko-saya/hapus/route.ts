import { cookies } from "next/headers";
import { klienPenjual } from "@/lib/db";
import { GalatApi } from "@/lib/db/galat";
import {
  cekSyaratHapusToko,
  cekTokenVerifHapus,
  hapusTokoPermanen,
  NAMA_COOKIE_VERIF_HAPUS,
  penggunaPakaiGoogle,
} from "@/lib/db/hapus-toko";
import { untukPenjual } from "@/lib/db/respons";

async function ambilPenggunaLogin() {
  const klien = await klienPenjual();
  const { data, error } = await klien.auth.getUser();
  if (error || !data.user) throw new GalatApi("belum_login");
  return data.user;
}

export const GET = untukPenjual(async (toko) => {
  const [user, kue] = await Promise.all([ambilPenggunaLogin(), cookies()]);
  const pakaiGoogle = penggunaPakaiGoogle(user);
  const terverifikasi = !pakaiGoogle || cekTokenVerifHapus(kue.get(NAMA_COOKIE_VERIF_HAPUS)?.value, user.id);
  const syarat = await cekSyaratHapusToko(toko.id);
  return {
    pakai_google: pakaiGoogle,
    email: user.email ?? null,
    terverifikasi,
    ...syarat,
  };
});

export const DELETE = untukPenjual(async (toko) => {
  const [user, kue] = await Promise.all([ambilPenggunaLogin(), cookies()]);
  const pakaiGoogle = penggunaPakaiGoogle(user);

  if (pakaiGoogle) {
    const sah = cekTokenVerifHapus(kue.get(NAMA_COOKIE_VERIF_HAPUS)?.value, user.id);
    if (!sah) {
      throw new GalatApi("asal_ditolak", "Verifikasi akun Google Anda terlebih dahulu sebelum menghapus toko.");
    }
  }

  const hasil = await hapusTokoPermanen(toko);
  kue.set(NAMA_COOKIE_VERIF_HAPUS, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return hasil;
});
