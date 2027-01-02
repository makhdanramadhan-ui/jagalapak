import { describe, expect, it } from "vitest";
import {
  bacaBatasBatalMenit,
  ekstrakBatasBatalMenit,
  normalisasiUsername,
  statusBisaAjukanRefund,
  statusBisaBatal,
} from "./pembeli";

describe("normalisasiUsername", () => {
  it("menerima username sah dan menghapus awalan @", () => {
    expect(normalisasiUsername("@Armax_06")).toBe("armax_06");
    expect(normalisasiUsername("budi123")).toBe("budi123");
  });

  it("menolak username terlalu pendek atau berkarakter terlarang", () => {
    expect(normalisasiUsername("ab")).toBeNull();
    expect(normalisasiUsername("nama spasi")).toBeNull();
    expect(normalisasiUsername("user-dash")).toBeNull();
  });
});

describe("batas pembatalan", () => {
  it("membaca menit, jam, hari, dan larangan batal dari teks aturan", () => {
    expect(ekstrakBatasBatalMenit("Pembatalan maksimal 3 jam setelah pemesanan")).toBe(180);
    expect(ekstrakBatasBatalMenit("Maksimal 30 menit")).toBe(30);
    expect(ekstrakBatasBatalMenit("Bisa batal maksimal 1 hari")).toBe(1440);
    expect(ekstrakBatasBatalMenit("Pesanan tidak bisa dibatalkan")).toBe(0);
  });

  it("mengutamakan kolom batas_batal_menit lalu fallback ke pengetahuan", () => {
    expect(bacaBatasBatalMenit({ batas_batal_menit: 120 }, [{ topik: "Pembatalan", isi: "maksimal 3 jam" }])).toBe(120);
    expect(bacaBatasBatalMenit({ batas_batal_menit: null }, [{ topik: "Pembatalan", isi: "maksimal 3 jam" }])).toBe(180);
  });

  it("memblokir pembatalan saat lewat batas waktu atau sudah diproses", () => {
    const dibuat = "2027-01-02T10:00:00Z";
    const dalamBatas = new Date("2027-01-02T11:30:00Z");
    const lewatBatas = new Date("2027-01-02T13:05:00Z");

    expect(statusBisaBatal({ status: "menunggu", dibuat_pada: dibuat }, 180, dalamBatas)).toMatchObject({
      boleh: true,
      sisaMenit: 90,
    });
    expect(statusBisaBatal({ status: "menunggu", dibuat_pada: dibuat }, 180, lewatBatas)).toMatchObject({
      boleh: false,
    });
    expect(statusBisaBatal({ status: "diproses", dibuat_pada: dibuat }, 180, dalamBatas)).toMatchObject({
      boleh: false,
    });
    expect(statusBisaBatal({ status: "menunggu", dibuat_pada: dibuat }, 0, dalamBatas)).toMatchObject({
      boleh: false,
    });
  });

  it("hanya mengizinkan pengajuan refund jika pembayaran sudah masuk", () => {
    expect(statusBisaAjukanRefund({ status: "dibatalkan", pembayaran: { status: "lunas" } })).toBe(true);
    expect(statusBisaAjukanRefund({ status: "dibatalkan", pembayaran: { status: "menunggu_bayar" } })).toBe(false);
    expect(statusBisaAjukanRefund({ status: "dibatalkan", pembayaran: null })).toBe(false);
  });
});
