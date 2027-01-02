import { z } from "zod";
import { klienPenjual } from "@/lib/db";
import { akunPembeliSaya, simpanAkunPembeli } from "@/lib/db/pembeli";
import { bacaBody, jawab, periksaAsal } from "@/lib/db/respons";

const skema = z.strictObject({
  username: z.string().trim().min(3).max(30),
});

export function GET() {
  return jawab(async () => akunPembeliSaya());
}

export function POST(request: Request) {
  return jawab(async () => {
    periksaAsal(request);
    const { username } = await bacaBody(request, skema);
    return { akun: await simpanAkunPembeli(username) };
  });
}

export function DELETE(request: Request) {
  return jawab(async () => {
    periksaAsal(request);
    const klien = await klienPenjual();
    await klien.auth.signOut({ scope: "local" });
    return { keluar: true };
  });
}
