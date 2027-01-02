import { GalatApi } from "@/lib/db/galat";
import { sidikIp, wajibKuota } from "@/lib/db/kuota";
import { bacaNota } from "@/lib/db/publik";
import { rupiah, waktuTerima } from "@/lib/format";
import { buatPdfNota, type BarisPdf } from "@/lib/pdf";

const HEADERS_AMAN = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
};

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    await wajibKuota(`nota_pdf:${sidikIp(request)}`, 60, 60);
  } catch (galat) {
    if (galat instanceof GalatApi && galat.status === 429) {
      return Response.json(
        { error: { code: galat.code, message: galat.message } },
        { status: 429, headers: { ...HEADERS_AMAN, "Retry-After": "60" } },
      );
    }
    throw galat;
  }

  const token = (await params).token;
  const nota = await bacaNota(token);
  if (!nota) return new Response(null, { status: 404, headers: HEADERS_AMAN });

  const namaToko = nota.toko.nama ?? "Toko kue";
  const baris: BarisPdf[] = [
    { teks: namaToko, tebal: true, ukuran: 18 },
    ...(nota.toko.alamat ? [{ teks: nota.toko.alamat }] : []),
    { teks: "" },
    { teks: `Nota ${nota.kode} (${nota.status})`, tebal: true, ukuran: 13 },
    { teks: `${nota.cara_terima === "antar" ? "Diantar" : "Diambil"}: ${waktuTerima(nota)}` },
    ...(nota.alamat_antar ? [{ teks: `Alamat: ${nota.alamat_antar}` }] : []),
    { teks: "" },
    { teks: "Rincian pesanan:", tebal: true },
    ...nota.item.flatMap((i) => {
      const detail = Object.entries(i.detail)
        .map(([k, v]) => `${k}: ${v}`)
        .join(", ");
      return [
        { teks: `${i.jumlah}x ${i.nama_produk} - ${rupiah(i.harga_satuan * i.jumlah)}` },
        ...(detail ? [{ teks: `   ${detail}` }] : []),
      ];
    }),
    ...(nota.ongkir > 0 ? [{ teks: `Ongkir - ${rupiah(nota.ongkir)}` }] : []),
    { teks: "" },
    { teks: `Total: ${rupiah(nota.total)}`, tebal: true, ukuran: 13 },
    ...(nota.catatan ? [{ teks: `Catatan: ${nota.catatan}` }] : []),
  ];

  if (nota.refund && nota.refund.length > 0) {
    baris.push({ teks: "" }, { teks: "Status pengembalian dana:", tebal: true });
    for (const r of nota.refund) {
      const status =
        r.status === "tercatat"
          ? "Sudah ditransfer"
          : r.status === "dibatalkan"
            ? "Dibatalkan"
            : "Menunggu transfer";
      baris.push({ teks: `- ${status}: ${rupiah(r.nominal)}` });
    }
  }

  const pdf = buatPdfNota(baris);
  return new Response(pdf, {
    status: 200,
    headers: {
      ...HEADERS_AMAN,
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="nota-${nota.kode}.pdf"`,
    },
  });
}
