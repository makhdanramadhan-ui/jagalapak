import { daftarPercakapan } from "@/lib/db/percakapan";
import { untukPenjual } from "@/lib/db/respons";

export const GET = untukPenjual((toko, request) =>
  daftarPercakapan(toko.id, new URL(request.url).searchParams.get("perlu_dibalas") === "true"),
);
