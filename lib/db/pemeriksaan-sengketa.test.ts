import { beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";

vi.mock("server-only", () => ({}));

const { rpcV2Mock, detailPesananMock, kirimPesanMock } = vi.hoisted(() => ({
  rpcV2Mock: vi.fn(),
  detailPesananMock: vi.fn(),
  kirimPesanMock: vi.fn(),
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
  kirimPesan: kirimPesanMock,
}));

vi.mock("@/lib/db/bukti", () => ({
  alamatBukti: vi.fn().mockResolvedValue("https://contoh/signed.jpg"),
}));

vi.mock("@/lib/db/klien", () => ({
  dbServer: () => ({
    from: (tabel: string) => {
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
        maybeSingle: () =>
          tabel === "pembayaran"
            ? Promise.resolve({
                data: {
                  id: "66666666-6666-4666-8666-666666666666",
                  toko_id: "11111111-1111-4111-8111-111111111111",
                  pesanan_id: "22222222-2222-4222-8222-222222222222",
                  metode: "di_muka",
                  status: "menunggu_bayar",
                  nominal: 100000,
                  dana_diterima: null,
                  tujuan_snapshot: { qris_url: null, rekening: "BCA 123", nama_penerima: "Kue" },
                  durasi_detik: 10800,
                  instruksi_terkirim_pada: "2027-01-02T00:01:00Z",
                  kedaluwarsa_pada: "2027-01-02T03:01:00Z",
                  lunas_pada: null,
                  dibuat_pada: "2027-01-02T00:01:00Z",
                  diperbarui_pada: "2027-01-02T00:01:00Z",
                },
                error: null,
              })
            : detailPesananMock(),
        then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(ok),
      };
      return rantai;
    },
    rpc: () => Promise.resolve({ data: [], error: null }),
  }),
}));

import { POST as postKirimInstruksi } from "@/app/api/pesanan/[id]/kirim-instruksi/route";
import { POST as postKaitkanBukti } from "@/app/api/pesanan/[id]/kaitkan-bukti/route";
import { POST as postPeriksaBukti } from "@/app/api/pesanan/[id]/periksa-bukti/route";
import { POST as postSengketa } from "@/app/api/pesanan/[id]/sengketa/route";

const TOKO_ID = "11111111-1111-4111-8111-111111111111";
const PESANAN_ID = "22222222-2222-4222-8222-222222222222";
const BUKTI_ID = "33333333-3333-4333-8333-333333333333";
const PESAN_ID = "44444444-4444-4444-8444-444444444444";

function buatReq(body: unknown, kunci: string | null = randomUUID()) {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    origin: "http://localhost",
  };
  if (kunci) headers["idempotency-key"] = kunci;
  return new Request(`http://localhost/api/pesanan/${PESANAN_ID}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

function konteks() {
  return { params: Promise.resolve({ id: PESANAN_ID }) };
}

function pesananContoh(tambahan: Record<string, unknown> = {}) {
  return {
    data: {
      id: PESANAN_ID,
      toko_id: TOKO_ID,
      kode: "JL-0001",
      pelanggan_id: "55555555-5555-4555-8555-555555555555",
      status: "disetujui",
      versi: 3,
      perlu_rekonsiliasi: false,
      tanggal_ambil: "2027-01-05",
      jam_ambil: "10:00",
      cara_terima: "ambil",
      alamat_antar: null,
      ongkir: 0,
      diajukan_pada: null,
      selesai_pada: null,
      dibatalkan_pada: null,
      alasan_batal: null,
      total: 100000,
      catatan: null,
      alasan_tolak: null,
      nota_terkirim: false,
      dibuat_pada: "2027-01-02T00:00:00Z",
      diputuskan_pada: "2027-01-02T00:01:00Z",
      pelanggan: { id: "55555555-5555-4555-8555-555555555555", nama: "Budi", kanal: "web" },
      item: [],
      bukti: [],
      ...tambahan,
    },
    error: null,
  };
}

describe("Endpoint Phase 5.4 pemeriksaan bukti dan sengketa", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    detailPesananMock.mockResolvedValue(pesananContoh());
    rpcV2Mock.mockResolvedValue({ ok: true });
    kirimPesanMock.mockResolvedValue(undefined);
  });

  it("menolak permintaan tanpa Idempotency-Key dengan 400 kunci_wajib", async () => {
    const res = await postSengketa(buatReq({ versi: 3, keputusan: "buka", alasan: "Cek mutasi" }, null), konteks());
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: "kunci_wajib" } });
  });

  it("menolak field tak dikenal pada periksa-bukti dengan 400 masukan_tidak_valid", async () => {
    const res = await postPeriksaBukti(
      buatReq({ versi: 3, bukti_id: BUKTI_ID, keputusan: "terima", alasan: "Cocok", ekstra: true }),
      konteks(),
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: "masukan_tidak_valid" } });
  });

  it("memanggil periksa_bukti_v2 saat body valid", async () => {
    const kunci = randomUUID();
    const res = await postPeriksaBukti(
      buatReq({ versi: 3, bukti_id: BUKTI_ID, keputusan: "terima", alasan: "Mutasi cocok" }, kunci),
      konteks(),
    );
    expect(res.status).toBe(200);
    expect(rpcV2Mock).toHaveBeenCalledWith(
      "periksa_bukti_v2",
      expect.objectContaining({
        p_toko_id: TOKO_ID,
        p_pesanan_id: PESANAN_ID,
        p_bukti_id: BUKTI_ID,
        p_kunci: kunci,
        p_versi: 3,
        p_keputusan: "terima",
        p_alasan: "Mutasi cocok",
      }),
      "Memeriksa bukti pembayaran",
    );
  });

  it("memanggil sengketa_dana_v2 untuk buka dan tutup sengketa", async () => {
    const kunci = randomUUID();
    const res = await postSengketa(
      buatReq({ versi: 3, keputusan: "buka", alasan: "Dana belum masuk mutasi" }, kunci),
      konteks(),
    );
    expect(res.status).toBe(200);
    expect(rpcV2Mock).toHaveBeenCalledWith(
      "sengketa_dana_v2",
      expect.objectContaining({
        p_toko_id: TOKO_ID,
        p_pesanan_id: PESANAN_ID,
        p_kunci: kunci,
        p_versi: 3,
        p_keputusan: "buka",
        p_alasan: "Dana belum masuk mutasi",
      }),
      "Memproses sengketa dana",
    );
  });

  it("memanggil kaitkan_bukti_v2 untuk mengaitkan foto kandidat", async () => {
    const kunci = randomUUID();
    const res = await postKaitkanBukti(
      buatReq({ versi: 3, pesan_id: PESAN_ID, keputusan: "kaitkan", alasan: "Foto untuk JL-0001" }, kunci),
      konteks(),
    );
    expect(res.status).toBe(200);
    expect(rpcV2Mock).toHaveBeenCalledWith(
      "kaitkan_bukti_v2",
      expect.objectContaining({
        p_toko_id: TOKO_ID,
        p_pesanan_id: PESANAN_ID,
        p_pesan_id: PESAN_ID,
        p_kunci: kunci,
        p_versi: 3,
        p_keputusan: "kaitkan",
        p_alasan: "Foto untuk JL-0001",
      }),
      "Mengaitkan bukti pembayaran",
    );
  });

  it("kirim-instruksi mengirim ulang pesan dan memanggil catat_instruksi_v2", async () => {
    const kunci = randomUUID();
    const res = await postKirimInstruksi(buatReq({ versi: 3 }, kunci), konteks());
    expect(res.status).toBe(200);
    expect(kirimPesanMock).toHaveBeenCalledTimes(1);
    expect(rpcV2Mock).toHaveBeenCalledWith(
      "catat_instruksi_v2",
      expect.objectContaining({
        p_toko_id: TOKO_ID,
        p_berhasil: true,
        p_kunci: kunci,
      }),
      "Mencatat pengiriman instruksi",
    );
  });
});
