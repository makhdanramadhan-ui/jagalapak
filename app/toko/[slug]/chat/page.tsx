import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { GalatApi } from "@/lib/db/galat";
import { akunPembeliSaya } from "@/lib/db/pembeli";
import { katalog, tokoUntukPengunjung } from "@/lib/db/publik";
import { saranChat } from "@/lib/saran-chat";
import { ChatPembeli } from "./chat-pembeli";

export const metadata: Metadata = { title: "Chat" };

export default async function HalamanChat({ params, searchParams }: PageProps<"/toko/[slug]/chat">) {
  const [{ slug }, { kue }] = await Promise.all([params, searchParams]);
  const kunjungan = await tokoUntukPengunjung(slug).catch((galat: unknown) => {
    if (galat instanceof GalatApi && galat.code === "tidak_ditemukan") notFound();
    throw galat;
  });
  const { toko, milikSendiri } = kunjungan;
  if (!milikSendiri) {
    const { akun } = await akunPembeliSaya();
    if (!akun) {
      const tujuan = `/toko/${slug}/chat${typeof kue === "string" ? `?kue=${encodeURIComponent(kue)}` : ""}`;
      redirect(`/toko/${slug}/masuk?lanjut=${encodeURIComponent(tujuan)}`);
    }
  }
  const { produk } = await katalog(toko);
  const dipilih = produk.find((p) => p.id === kue);
  return (
    <ChatPembeli
      slug={slug}
      nama={toko.nama ?? ""}
      warna={toko.warna}
      kembali={toko.status === "aktif" ? `/toko/${slug}` : "/mulai"}
      terimaFoto={toko.cara_bayar === "di_muka"}
      saran={saranChat(produk)}
      awal={dipilih ? `Halo, saya mau pesan ${dipilih.nama}` : ""}
    />
  );
}
