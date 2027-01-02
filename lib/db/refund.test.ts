import { beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";

vi.mock("server-only", () => ({}));

const { rpcV2Mock, detailPesananMock, simpanBuktiPrivatMock } = vi.hoisted(() => ({
  rpcV2Mock: vi.fn(),
  detailPesananMock: vi.fn(),
  simpanBuktiPrivatMock: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  ambilTokoSaya: vi.fn().mockResolvedValue({ id: "11111111-1111-4111-8111-111111111111" }),
}));

vi.mock("@/lib/db/v2", async () => {
  const asli = await vi.importActual<typeof import("@/lib/db/v2")>("@/lib/db/v2");
  return { ...asli, rpcV2: rpcV2Mock };
});

vi.mock("@/lib/whatsapp", () => ({
  kirimKedaluwarsa: vi.fn(),
  kirimPesan: vi.fn(),
}));

vi.mock("@/lib/db/bukti", () => ({
  alamatBukti: vi.fn().mockResolvedValue("https://contoh/signed.jpg"),
  simpanBuktiPrivat: simpanBuktiPrivatMock,
}));

vi.mock("@/lib/db/klien", () => ({
  dbServer: () => {
    const rantai = {
      select: () => rantai,
      eq: () => rantai,
      neq: () => rantai,
      or: () => rantai,
      in: () => rantai,
      match: () => rantai,
      is: () => rantai,
      order: () => rantai,
      limit: () => rantai,
      maybeSingle: () => detailPesananMock(),
      then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(ok),
    };
    return { from: () => rantai, rpc: () => Promise.resolve({ data: [], error: null }) };
  },
}));

import { POST as postRefund } from "@/app/api/pesanan/[id]/refund/route";
import { POST as postBuktiRefund } from "@/app/api/pesanan/[id]/refund/[refundId]/bukti/route";
import { POST as postBatalRefund } from "@/app/api/pesanan/[id]/refund/[refundId]/batal/route";

const TOKO_ID = "11111111-1111-4111-8111-111111111111";
const PESANAN_ID = "22222222-2222-4222-8222-222222222222";
const REFUND_ID = "33333333-3333-4333-8333-333333333333";

function reqJson(body: unknown, kunci: string | null = randomUUID()) {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    origin: "http://localhost",
  };
  if (kunci) headers["idempotency-key"] = kunci;
  return new Request(`http://localhost/api/pesanan/${PESANAN_ID}/refund`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

function reqForm(form: FormData, kunci: string | null = randomUUID()) {
  const headers: Record<string, string> = { origin: "http://localhost" };
  if (kunci) headers["idempotency-key"] = kunci;
  return new Request(`http://localhost/api/pesanan/${PESANAN_ID}/refund/${REFUND_ID}/bukti`, {
    method: "POST",
    headers,
    body: form,
  });
}

describe("Endpoint Phase 5.5 refund dan bukti refund", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    simpanBuktiPrivatMock.mockResolvedValue(`${TOKO_ID}/${PESANAN_ID}/bukti.png`);
    rpcV2Mock.mockResolvedValue({ ok: true });
    detailPesananMock.mockResolvedValue({
      data: {
        id: PESANAN_ID,
        toko_id: TOKO_ID,
        kode: "JL-0001",
        pelanggan_id: "44444444-4444-4444-8444-444444444444",
        status: "selesai",
        versi: 5,
        perlu_rekonsiliasi: false,
        tanggal_ambil: "2027-01-05",
        jam_ambil: "10:00",
        cara_terima: "ambil",
        alamat_antar: null,
        ongkir: 0,
        diajukan_pada: null,
        selesai_pada: "2027-01-02T01:00:00Z",
        dibatalkan_pada: null,
        alasan_batal: null,
        total: 100000,
        catatan: null,
        alasan_tolak: null,
        nota_terkirim: true,
        dibuat_pada: "2027-01-02T00:00:00Z",
        diputuskan_pada: "2027-01-02T00:05:00Z",
        pelanggan: { id: "44444444-4444-4444-8444-444444444444", nama: "Budi", kanal: "web" },
        item: [],
        bukti: [],
      },
      error: null,
    });
  });

  it("ajukan refund memanggil catat_refund_v2 dengan dana_diterima", async () => {
    const kunci = randomUUID();
    const res = await postRefund(
      reqJson({ versi: 5, nominal: 25000, alasan: "Kue kurang satu", dana_diterima: 100000 }, kunci),
      { params: Promise.resolve({ id: PESANAN_ID }) },
    );
    expect(res.status).toBe(200);
    expect(rpcV2Mock).toHaveBeenCalledWith(
      "catat_refund_v2",
      expect.objectContaining({
        p_toko_id: TOKO_ID,
        p_pesanan_id: PESANAN_ID,
        p_aksi: "ajukan",
        p_nominal: 25000,
        p_dana_diterima: 100000,
        p_kunci: kunci,
      }),
      "Mengajukan refund",
    );
  });

  it("bukti refund menolak transfer_pada di masa depan dengan 400", async () => {
    const form = new FormData();
    form.set("versi", "5");
    form.set("transfer_pada", new Date(Date.now() + 3600_000).toISOString());
    form.set("foto", new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], { type: "image/png" }));
    const res = await postBuktiRefund(reqForm(form), { params: Promise.resolve({ id: PESANAN_ID, refundId: REFUND_ID }) });
    expect(res.status).toBe(400);
    expect(simpanBuktiPrivatMock).not.toHaveBeenCalled();
  });

  it("bukti refund mengunggah foto privat dan memanggil catat_refund_v2 aksi catat", async () => {
    const kunci = randomUUID();
    const form = new FormData();
    form.set("versi", "5");
    form.set("transfer_pada", "2027-01-02T03:00:00+07:00");
    form.set("foto", new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], { type: "image/png" }));
    const res = await postBuktiRefund(reqForm(form, kunci), { params: Promise.resolve({ id: PESANAN_ID, refundId: REFUND_ID }) });
    expect(res.status).toBe(200);
    expect(simpanBuktiPrivatMock).toHaveBeenCalledTimes(1);
    expect(rpcV2Mock).toHaveBeenCalledWith(
      "catat_refund_v2",
      expect.objectContaining({
        p_toko_id: TOKO_ID,
        p_pesanan_id: PESANAN_ID,
        p_refund_id: REFUND_ID,
        p_aksi: "catat",
        p_kunci: kunci,
      }),
      "Mencatat bukti refund",
    );
  });

  it("batal refund memanggil catat_refund_v2 aksi batal", async () => {
    const kunci = randomUUID();
    const res = await postBatalRefund(
      reqJson({ versi: 5, alasan: "Pembeli sepakat ganti kue" }, kunci),
      { params: Promise.resolve({ id: PESANAN_ID, refundId: REFUND_ID }) },
    );
    expect(res.status).toBe(200);
    expect(rpcV2Mock).toHaveBeenCalledWith(
      "catat_refund_v2",
      expect.objectContaining({
        p_toko_id: TOKO_ID,
        p_pesanan_id: PESANAN_ID,
        p_refund_id: REFUND_ID,
        p_aksi: "batal",
        p_alasan: "Pembeli sepakat ganti kue",
        p_kunci: kunci,
      }),
      "Membatalkan kewajiban refund",
    );
  });
});
