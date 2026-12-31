import { katalog, tokoUntukPengunjung } from "@/lib/db/publik";
import { jawab } from "@/lib/db/respons";

export function GET(_: Request, { params }: RouteContext<"/api/toko/[slug]">) {
  return jawab(async () => katalog((await tokoUntukPengunjung((await params).slug)).toko));
}
