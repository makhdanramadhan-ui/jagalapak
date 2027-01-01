import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Toko } from "@/lib/tipe";
import { daftarProduk, skemaProduk, ubahProduk } from "./produk";
import { katalog } from "./publik";
import { skemaToko, tokoPenjual, ubahToko } from "./toko";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/agen", () => ({ hitungKemajuan: async () => ({ siap_dibuka: true }) }));

const toko = {
  id: "t", pemilik_id: "internal", nama: "Toko", jam_buka: "Senin-Jumat, 08:00-17:00",
  ig_account_id: "ig", rekening: "rahasia", ongkir: 0, wilayah_antar: "Bogor",
  preferensi_push: { pesanan: false },
} as Toko;
const kue = { id: "p", stok: 10, satuan: "potong", urutan: 2 };
const tulis = vi.fn();

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://uji.supabase.co");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "uji");
  vi.stubGlobal("fetch", async (input: string, init: RequestInit) => {
    const url = new URL(input);
    if (url.pathname.endsWith("/rpc/stok_ditahan")) {
      expect(JSON.parse(String(init.body))).toEqual({ p_toko_id: "t" });
      return Response.json([{ produk_id: "p", jumlah: 3 }]);
    }
    if (init.method === "PATCH") {
      const isi = JSON.parse(String(init.body));
      tulis(isi);
      return Response.json({ ...(url.pathname.endsWith("/toko") ? toko : kue), ...isi });
    }
    expect(url.searchParams.get("toko_id")).toBe("eq.t");
    expect(url.searchParams.get("order")).toContain("urutan.asc,nama.asc");
    if (url.searchParams.get("select") !== "*") {
      expect(url.searchParams.get("aktif")).toBe("eq.true");
      expect(url.searchParams.get("select")).toBe("id,nama,deskripsi,harga,satuan,cara_jual,stok,detail_wajib,foto_url,urutan");
    }
    return Response.json([kue]);
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it("memisahkan stok fisik, ditahan dan tersedia pada daftar serta perubahan produk", async () => {
  expect((await daftarProduk("t"))[0]).toMatchObject({ stok: 10, stok_ditahan: 3, stok_tersedia: 7 });
  expect(await ubahProduk("t", "p", { stok: 8 })).toMatchObject({ stok: 8, stok_ditahan: 3, stok_tersedia: 5 });
  expect(skemaProduk.parse({ urutan: 5 })).toEqual({ urutan: 5 });
  expect(skemaProduk.safeParse({ urutan: -1 }).success).toBe(false);
});

it("membatasi katalog ke stok tersedia, jadwal dan pilihan pengiriman publik", async () => {
  const data = await katalog(toko);
  expect(data.produk).toEqual([{ ...kue, stok: 7 }]);
  expect(data.toko).toMatchObject({
    ongkir: 0, wilayah_antar: "Bogor", cara_terima: ["ambil", "antar"], hari_buka: [1, 2, 3, 4, 5],
  });
  expect(data.toko).not.toHaveProperty("rekening");
  expect(data.toko).not.toHaveProperty("ig_account_id");
  expect((await katalog({ ...toko, ongkir: null })).toko).toMatchObject({ cara_terima: ["ambil"], wilayah_antar: "" });
});

it("menyajikan kemajuan tanpa identitas kanal dan pemilik", async () => {
  const hasil = await tokoPenjual({ ...toko, token: "internal" } as Toko);
  expect(hasil).toMatchObject({ instagram_terhubung: true, kemajuan: { siap_dibuka: true } });
  for (const kolom of ["pemilik_id", "ig_account_id", "token"]) expect(hasil).not.toHaveProperty(kolom);
});

it("menyatukan jadwal dan preferensi parsial dengan nilai tersimpan", async () => {
  await ubahToko(toko, skemaToko.parse({ tutup_pukul: "18:00:00", preferensi_push: { refund: false }, gaya: "galeri" }));
  expect(tulis).toHaveBeenCalledWith({
    hari_buka: [1, 2, 3, 4, 5], buka_pukul: "08:00", tutup_pukul: "18:00", jam_buka: "Senin-Jumat, 08:00-18:00",
    preferensi_push: { pesanan: false, refund: false }, gaya: "galeri",
  });
  await ubahToko(toko, { jam_buka: "Sabtu 09.00-13.00" });
  expect(tulis).toHaveBeenLastCalledWith(expect.objectContaining({ hari_buka: [6], buka_pukul: "09:00", tutup_pukul: "13:00" }));
});

it("menolak jadwal yang bertabrakan dan foto lintas toko sebelum menulis", async () => {
  expect(skemaToko.safeParse({ hari_buka: [1, 1] }).success).toBe(false);
  expect(skemaToko.safeParse({ buka_pukul: "25:00" }).success).toBe(false);
  await expect(ubahToko(toko, { buka_pukul: "18:00" })).rejects.toMatchObject({ status: 400 });
  const url = "https://uji.supabase.co/storage/v1/object/public/foto/lain/sampul/00000000-0000-4000-8000-000000000000.jpg";
  await expect(ubahToko(toko, { foto_sampul: url })).rejects.toMatchObject({ status: 400 });
  expect(tulis).not.toHaveBeenCalled();
});
