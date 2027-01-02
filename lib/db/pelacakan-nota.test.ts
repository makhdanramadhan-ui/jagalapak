import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { bacaNotaMock, wajibKuotaMock, rpcMock } = vi.hoisted(() => ({
  bacaNotaMock: vi.fn(),
  wajibKuotaMock: vi.fn(),
  rpcMock: vi.fn(),
}));

vi.mock("@/lib/db/kuota", () => ({
  sidikIp: () => "127.0.0.1",
  wajibKuota: wajibKuotaMock,
}));

vi.mock("@/lib/db/publik", async () => {
  const asli = await vi.importActual<typeof import("@/lib/db/publik")>("@/lib/db/publik");
  return { ...asli, bacaNota: bacaNotaMock };
});

vi.mock("@/lib/db/klien", () => ({
  dbServer: () => ({ rpc: rpcMock }),
}));

import { GalatApi } from "@/lib/db/galat";
import { bacaLacak } from "@/lib/db/publik";
import { buatPdfNota } from "@/lib/pdf";
import { GET as getPdf } from "@/app/nota/[token]/pdf/route";

describe("Phase 5.6 pelacakan, nota digital dan PDF", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    wajibKuotaMock.mockResolvedValue(undefined);
  });

  it("buatPdfNota menghasilkan dokumen PDF 1.4 yang valid", () => {
    const bytes = buatPdfNota([{ teks: "Toko Kue", tebal: true, ukuran: 18 }, { teks: "Total: Rp100.000" }]);
    const teks = Buffer.from(bytes).toString("latin1");
    expect(teks.startsWith("%PDF-1.4")).toBe(true);
    expect(teks).toContain("Toko Kue");
    expect(teks).toContain("Total: Rp100.000");
    expect(teks.trimEnd().endsWith("%%EOF")).toBe(true);
  });

  it("GET /nota/[token]/pdf mengembalikan 404 jika nota tidak sah atau dicabut", async () => {
    bacaNotaMock.mockResolvedValue(null);
    const res = await getPdf(new Request("http://localhost/nota/tok/pdf"), {
      params: Promise.resolve({ token: "a".repeat(32) }),
    });
    expect(res.status).toBe(404);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    expect(res.headers.get("Referrer-Policy")).toBe("no-referrer");
  });

  it("GET /nota/[token]/pdf membalas 429 saat kuota habis", async () => {
    wajibKuotaMock.mockRejectedValue(new GalatApi("kuota_habis"));
    const res = await getPdf(new Request("http://localhost/nota/tok/pdf"), {
      params: Promise.resolve({ token: "a".repeat(32) }),
    });
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("60");
  });

  it("GET /nota/[token]/pdf mengembalikan PDF dengan status refund tanpa mengubah total", async () => {
    bacaNotaMock.mockResolvedValue({
      kode: "JL-0042",
      status: "selesai",
      tanggal_ambil: "2027-01-05",
      jam_ambil: "10:00",
      cara_terima: "ambil",
      alamat_antar: null,
      ongkir: 0,
      total: 100000,
      catatan: null,
      toko: { nama: "Toko Bunda", alamat: "Dramaga", slug: "bunda", jam_buka: "08.00-17.00", warna: "cokelat" },
      item: [{ id: "1", nama_produk: "Brownies", harga_satuan: 50000, jumlah: 2, detail: {} }],
      refund: [{ id: "r1", nominal: 25000, alasan: "Kurang", status: "tercatat", transfer_pada: "2027-01-05T04:00:00Z" }],
    });
    const res = await getPdf(new Request("http://localhost/nota/tok/pdf"), {
      params: Promise.resolve({ token: "a".repeat(32) }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/pdf");
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    expect(res.headers.get("Referrer-Policy")).toBe("no-referrer");
    const body = Buffer.from(await res.arrayBuffer()).toString("latin1");
    expect(body).toContain("Total: Rp100.000");
    expect(body).toContain("Sudah ditransfer: Rp25.000");
  });

  it("bacaLacak menolak token pendek dan memanggil lacak_pesanan_v2 untuk token sah", async () => {
    expect(await bacaLacak("pendek")).toBeNull();
    expect(rpcMock).not.toHaveBeenCalled();

    rpcMock.mockResolvedValue({ data: { kode: "JL-0042", status: "diproses", token_nota: null }, error: null });
    const res = await bacaLacak("b".repeat(64));
    expect(rpcMock).toHaveBeenCalledWith("lacak_pesanan_v2", { p_token: "b".repeat(64) });
    expect(res?.kode).toBe("JL-0042");
  });
});
