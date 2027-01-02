import { z } from "zod";
import { ajukanLangsung, GalatAlat } from "@/lib/agen";
import { jamSah } from "@/lib/agen/jam";
import { GalatApi } from "@/lib/db/galat";
import { simpanPesanMasuk } from "@/lib/db/publik";
import { bacaBody, jawab, kunciIdempotensi, periksaAsal } from "@/lib/db/respons";
import { mulaiChat } from "@/lib/db/sesi-chat";
import { sampaikan } from "@/lib/pesan-masuk";

const teks = z.string().trim().min(1).max(200);
const skema = z.strictObject({
  item: z
    .array(
      z.strictObject({
        produk_id: z.uuid(),
        jumlah: z.number().int().min(1).max(1000),
        detail: z
          .array(z.strictObject({ nama: teks, isi: teks }))
          .max(20)
          .refine((daftar) => new Set(daftar.map((d) => d.nama.toLowerCase())).size === daftar.length, {
            message: "Detail tidak boleh ganda.",
          }),
      }),
    )
    .min(1)
    .max(30),
  tanggal_ambil: z.iso.date(),
  jam_ambil: z.string().refine(jamSah),
  cara_terima: z.enum(["ambil", "antar"]),
  alamat_antar: z.string().trim().min(1).max(300).optional(),
  ongkir_pilihan: z.number().int().min(0).max(1_000_000).optional(),
  catatan: z.string().trim().max(500).optional(),
  total_dikonfirmasi: z.number().int().min(0).max(2147483647),
});

const JELAS_UNTUK_PEMBELI = ["stok_kurang", "tanggal_terlalu_dekat", "tanggal_tutup", "tanggal_penuh", "jam_tidak_bisa"];

function galatUntukPembeli(galat: unknown): unknown {
  if (!(galat instanceof GalatAlat)) return galat;
  const pesan = galat.message.replace(/ \(\d{4}-\d{2}-\d{2}\)/g, "");
  return new GalatApi(galat.code, JELAS_UNTUK_PEMBELI.includes(galat.code) ? pesan : undefined);
}

export function POST(request: Request, { params }: RouteContext<"/api/toko/[slug]/pesan">) {
  return jawab(async () => {
    periksaAsal(request);
    const kunci = kunciIdempotensi(request);
    const masukan = await bacaBody(request, skema);
    const { id: pelangganId } = await mulaiChat((await params).slug, request);
    const { ringkasan, ...hasil } = await ajukanLangsung({ ...masukan, pelangganId, kunci }).catch((galat: unknown) => {
      throw galatUntukPembeli(galat);
    });
    const sumber = await simpanPesanMasuk(pelangganId, ringkasan, {
      id: `pesan:${kunci}`,
      waktu: new Date().toISOString(),
      akun: "web:pesan",
    });
    if (sumber) await sampaikan(pelangganId, hasil);
    return { diajukan: true, kode: hasil.kode, versi: hasil.versi, status: hasil.status };
  });
}
