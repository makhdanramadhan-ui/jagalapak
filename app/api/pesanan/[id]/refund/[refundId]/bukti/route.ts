import { z } from "zod";
import { GalatApi } from "@/lib/db/galat";
import { bacaGambarMasuk } from "@/lib/db/gambar";
import { catatBuktiRefund } from "@/lib/db/pesanan";
import { formulirFoto, idSah, kunciIdempotensi, periksa, skemaVersi, untukPenjual } from "@/lib/db/respons";

void formulirFoto;
const skemaForm = z.object({
  versi: z.string().regex(/^[1-9]\d{0,9}$/),
  transfer_pada: z.iso.datetime({ offset: true }),
});

export const POST = untukPenjual<{ id: string; refundId: string }>(async (toko, request, { id, refundId }) => {
  const kunci = kunciIdempotensi(request);
  const form = await request.formData().catch(() => null);
  if (!form || [...form.keys()].sort().join() !== "foto,transfer_pada,versi") {
    throw new GalatApi("masukan_tidak_valid");
  }
  const bidang = periksa(skemaForm, {
    versi: form.get("versi"),
    transfer_pada: form.get("transfer_pada"),
  });
  const versi = periksa(skemaVersi, Number(bidang.versi));
  const waktu = Date.parse(bidang.transfer_pada);
  if (!Number.isFinite(waktu) || waktu > Date.now()) {
    throw new GalatApi("masukan_tidak_valid", "Waktu transfer tidak boleh di masa depan.");
  }
  const gambar = await bacaGambarMasuk(form.get("foto"));
  return catatBuktiRefund(
    toko.id,
    idSah(id),
    idSah(refundId),
    { versi, transfer_pada: bidang.transfer_pada, gambar },
    kunci,
  );
});
