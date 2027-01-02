import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { rpcV2Mock } = vi.hoisted(() => ({
  rpcV2Mock: vi.fn(),
}));

vi.mock("@/lib/db/v2", () => ({
  rpcV2: rpcV2Mock,
}));

vi.mock("@/lib/db/klien", () => ({
  dbServer: () => ({}),
}));

import { alasanTanggalDitolak, hariIniWib } from "@/lib/agen/tanggal";
import { simpanTanggalTutup } from "@/lib/db/toko";

describe("Phase 6.4 tanggal tutup dan jadwal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("simpanTanggalTutup memanggil simpan_tanggal_tutup_v3 dan mengembalikan pesanan_terdampak beserta tautan", async () => {
    const contoh = {
      toko_id: "t1",
      tanggal: "2027-01-15",
      alasan: "Acara keluarga",
      pesanan_terdampak: [
        {
          id: "p1",
          kode: "KUE-001",
          status: "diproses",
          cara_terima: "antar",
          pelanggan_nama: "Budi",
          tautan: "/dashboard/pesanan/p1",
        },
      ],
    };
    rpcV2Mock.mockResolvedValue(contoh);

    const hasil = await simpanTanggalTutup("t1", { tanggal: "2027-01-15", alasan: "Acara keluarga" });
    expect(rpcV2Mock).toHaveBeenCalledWith(
      "simpan_tanggal_tutup_v3",
      { p_toko_id: "t1", p_tanggal: "2027-01-15", p_alasan: "Acara keluarga" },
      "Menyimpan tanggal tutup",
    );
    expect(hasil.pesanan_terdampak).toHaveLength(1);
    expect(hasil.pesanan_terdampak[0]?.tautan).toBe("/dashboard/pesanan/p1");
  });

  it("menerapkan WIB konsisten pada pergantian hari, hari libur mingguan, tanggal tutup, dan kapasitas", () => {
    expect(hariIniWib(new Date("2027-01-09T16:59:59Z"))).toBe("2027-01-09");
    expect(hariIniWib(new Date("2027-01-09T17:00:00Z"))).toBe("2027-01-10");

    const toko = { minimal_hari_pesan: 2, kapasitas_harian: 1, jam_buka: "Senin-Sabtu, 08.00-17.00" };
    const jadwal = { tutup: ["2027-01-15"], terisi: { "2027-01-14": 1 } };

    // 2027-01-12 + 2 = 2027-01-14 -> kapasitas penuh
    expect(alasanTanggalDitolak("2027-01-13", { toko, adaPreorder: true, hariIni: "2027-01-12", jadwal })).toBe("terlalu_dekat");
    expect(alasanTanggalDitolak("2027-01-14", { toko, adaPreorder: true, hariIni: "2027-01-12", jadwal })).toBe("penuh");
    expect(alasanTanggalDitolak("2027-01-15", { toko, adaPreorder: true, hariIni: "2027-01-12", jadwal })).toBe("tutup");
    // 2027-01-17 adalah hari Minggu (libur rutin)
    expect(alasanTanggalDitolak("2027-01-17", { toko, adaPreorder: true, hariIni: "2027-01-12", jadwal })).toBe("tutup");
    expect(alasanTanggalDitolak("2027-01-16", { toko, adaPreorder: true, hariIni: "2027-01-12", jadwal })).toBeNull();
  });
});
