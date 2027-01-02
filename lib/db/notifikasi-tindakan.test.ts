import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { sendNotificationMock, rpcMock, langgananSelectMock } = vi.hoisted(() => ({
  sendNotificationMock: vi.fn(),
  rpcMock: vi.fn(),
  langgananSelectMock: vi.fn(),
}));

vi.mock("web-push", () => ({
  sendNotification: sendNotificationMock,
  WebPushError: class extends Error {
    statusCode = 500;
  },
}));

vi.mock("@/lib/db/klien", () => ({
  dbServer: () => ({
    rpc: rpcMock,
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => langgananSelectMock(),
        }),
      }),
    }),
  }),
}));

import { kategoriPreferensi, prosesPengingatNotifikasi } from "@/lib/notifikasi";

describe("Phase 6.3 pengingat notifikasi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = "pub";
    process.env.VAPID_PRIVATE_KEY = "priv";
    process.env.APP_URL = "https://kuelola.uji";
  });

  it("memetakan kategori notifikasi ke preferensi_push dengan benar", () => {
    expect(kategoriPreferensi("pesanan_baru")).toBe("pesanan");
    expect(kategoriPreferensi("bukti_masuk")).toBe("pembayaran");
    expect(kategoriPreferensi("sengketa_dana")).toBe("pembayaran");
    expect(kategoriPreferensi("refund_menunggu")).toBe("pembayaran");
    expect(kategoriPreferensi("perlu_dibalas")).toBe("percakapan");
    expect(kategoriPreferensi("kirim_balasan_tak_pasti")).toBe("percakapan");
  });

  it("prosesPengingatNotifikasi menghormati preferensi_push kategori dan mengirim ke perangkat aktif", async () => {
    rpcMock.mockResolvedValue({
      data: [
        {
          id: "n1",
          toko_id: "t1",
          kategori: "bukti_gagal",
          pesanan_id: "p1",
          pelanggan_id: null,
          pengingat_ke: 1,
          preferensi_push: { pesanan: true, pembayaran: false, percakapan: true },
        },
        {
          id: "n2",
          toko_id: "t1",
          kategori: "perlu_dibalas",
          pesanan_id: null,
          pelanggan_id: "c1",
          pengingat_ke: 1,
          preferensi_push: { pesanan: true, pembayaran: false, percakapan: true },
        },
      ],
      error: null,
    });
    langgananSelectMock.mockResolvedValue({
      data: [{ endpoint: "https://fcm.googleapis.com/fcm/send/abc", p256dh: "k", auth: "a" }],
      error: null,
    });
    sendNotificationMock.mockResolvedValue({});

    await prosesPengingatNotifikasi();

    expect(sendNotificationMock).toHaveBeenCalledTimes(1);
    expect(sendNotificationMock.mock.calls[0]?.[1]).toContain("/dashboard/chat?pelanggan=c1");
  });
});
