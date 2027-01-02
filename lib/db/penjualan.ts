import "server-only";
import { tambahHari } from "@/lib/agen/tanggal";
import type { Ringkasan } from "@/lib/tipe";
import { hasilWajib } from "./galat";
import { dbServer } from "./klien";
import { susunRingkasan, type PenjualanSah } from "./ringkasan";

const BARIS_PER_HALAMAN = 1000;

type Mutasi = {
  id: string;
  pesanan_id: string;
  jenis: "penjualan" | "refund";
  nilai: number;
  terjadi_pada: string;
};

type PesananRingkasItem = {
  id: string;
  status: string;
  pelanggan: { kanal: string };
  pembayaran: { status: string }[] | { status: string } | null;
  pesanan_item: { produk_id: string; nama_produk: string; jumlah: number }[];
};

function adalahLunas(pembayaran: PesananRingkasItem["pembayaran"]): boolean {
  if (!pembayaran) return false;
  return Array.isArray(pembayaran) ? pembayaran.some((b) => b.status === "lunas") : pembayaran.status === "lunas";
}

export async function ringkasanPenjualan(tokoId: string, dari: string, sampai: string): Promise<Ringkasan> {
  const db = dbServer();
  const setelahSampai = tambahHari(sampai, 1);
  const mutasi: Mutasi[] = [];
  for (let mulai = 0; ; mulai += BARIS_PER_HALAMAN) {
    const halaman = hasilWajib<Mutasi[]>(
      await db
        .from("mutasi_penjualan")
        .select("id, pesanan_id, jenis, nilai, terjadi_pada")
        .eq("toko_id", tokoId)
        .gte("terjadi_pada", `${dari}T00:00:00+07:00`)
        .lt("terjadi_pada", `${setelahSampai}T00:00:00+07:00`)
        .order("terjadi_pada")
        .order("id")
        .range(mulai, mulai + BARIS_PER_HALAMAN - 1),
      "Membaca mutasi penjualan",
    );
    mutasi.push(...halaman);
    if (halaman.length < BARIS_PER_HALAMAN) break;
  }
  if (mutasi.length === 0) return susunRingkasan([], dari, sampai);

  const ids = [...new Set(mutasi.map((m) => m.pesanan_id))];
  const pesanan = new Map<string, { sah: boolean; item: { produk_id: string; nama_produk: string; jumlah: number }[] }>();
  for (let i = 0; i < ids.length; i += 200) {
    const sebagian = ids.slice(i, i + 200);
    const baris = hasilWajib<PesananRingkasItem[]>(
      await db
        .from("pesanan")
        .select(
          "id, status, pelanggan!inner(kanal), pembayaran(status), pesanan_item!pesanan_item_pesanan_id_fkey(produk_id, nama_produk, jumlah)",
        )
        .eq("toko_id", tokoId)
        .in("id", sebagian)
        .returns<PesananRingkasItem[]>(),
      "Membaca pesanan penjualan",
    );
    for (const p of baris) {
      const sah = p.pelanggan.kanal !== "uji" && p.status === "selesai" && adalahLunas(p.pembayaran);
      pesanan.set(p.id, { sah, item: p.pesanan_item });
    }
  }

  const penjualanAsal = new Set(mutasi.filter((m) => m.jenis === "penjualan").map((m) => m.pesanan_id));
  const perluCekAsal = [...new Set(mutasi.filter((m) => m.jenis === "refund" && !penjualanAsal.has(m.pesanan_id)).map((m) => m.pesanan_id))];
  for (let i = 0; i < perluCekAsal.length; i += 200) {
    const sebagian = perluCekAsal.slice(i, i + 200);
    const asal = hasilWajib<{ pesanan_id: string }[]>(
      await db
        .from("mutasi_penjualan")
        .select("pesanan_id")
        .eq("toko_id", tokoId)
        .eq("jenis", "penjualan")
        .in("pesanan_id", sebagian),
      "Membaca penjualan asal refund",
    );
    for (const a of asal) penjualanAsal.add(a.pesanan_id);
  }

  const penjualan: PenjualanSah[] = mutasi
    .filter((m) => {
      const info = pesanan.get(m.pesanan_id);
      if (!info?.sah) return false;
      if (m.jenis === "refund" && !penjualanAsal.has(m.pesanan_id)) return false;
      return true;
    })
    .map((m) => ({
      nilai: m.nilai,
      terjadi_pada: m.terjadi_pada,
      jenis: m.jenis,
      pesanan_item: pesanan.get(m.pesanan_id)?.item ?? [],
    }));
  return susunRingkasan(penjualan, dari, sampai);
}
