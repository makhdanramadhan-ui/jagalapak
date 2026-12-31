import { after } from "next/server";
import { untukPenjual } from "@/lib/db/respons";
import { catatPesanInstagram } from "@/lib/instagram/terima";
import { jalankanBalasan } from "@/lib/pesan-masuk";

export const maxDuration = 120;

export const POST = untukPenjual(async (toko) => {
  if (!toko.ig_account_id || toko.status !== "aktif") return { aktif: false };
  const balasan = await catatPesanInstagram(toko, toko.ig_account_id);
  after(() => jalankanBalasan(balasan));
  return { aktif: true };
});
