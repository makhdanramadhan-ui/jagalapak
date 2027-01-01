import { NextResponse } from "next/server";
import { ambilTokoSaya } from "@/lib/db";
import { GalatApi, hasilWajib } from "@/lib/db/galat";
import { dbServer } from "@/lib/db/klien";
import { idSah } from "@/lib/db/respons";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
  try {
    const toko = await ambilTokoSaya();
    const id = idSah((await params).id);
    const nota = hasilWajib<{ token_nota: string; status: string }>(
      await dbServer().from("pesanan").select("token_nota, status")
        .eq("toko_id", toko.id).eq("id", id).maybeSingle(),
      "Membaca nota",
    );
    if (!nota || nota.status !== "selesai" || !nota.token_nota) throw new GalatApi("tidak_ditemukan");
    const res = NextResponse.redirect(new URL(`/nota/${encodeURIComponent(nota.token_nota)}`, request.url), 303);
    for (const [nama, nilai] of Object.entries(headers)) res.headers.set(nama, nilai);
    return res;
  } catch (galat) {
    const status = galat instanceof GalatApi ? galat.status : 500;
    return new Response(null, { status: status === 401 ? 401 : 404, headers });
  }
}
