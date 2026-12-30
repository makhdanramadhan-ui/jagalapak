import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dampingiPenjual } from "../agen-pendamping";
import { layaniPelanggan } from "../agen-toko";
import type { Penyedia } from "../model";
import { isiMemori, pelangganContoh, penyimpananMemori, pesananContoh, produkContoh, tokoContoh } from "./penyimpanan-memori";

const gemini: Penyedia = { nama: "gemini", url: "https://gemini.uji", kunci: "a", model: "g", simpanJejakPikir: true };
const groq: Penyedia = { nama: "groq", url: "https://groq.uji", kunci: "b", model: "q", simpanJejakPikir: false };

type Balasan = { teks?: string; alat?: [nama: string, masukan: unknown] } | number;
type Permintaan = { url: string; body: { messages: { role: string; content: string; tool_calls?: object[] }[] } };

const permintaan: Permintaan[] = [];
let naskah: (url: string) => Balasan;

beforeEach(() => {
  permintaan.length = 0;
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", async (url: string, init: { body: string }) => {
    permintaan.push({ url, body: JSON.parse(init.body) });
    const balasan = naskah(url);
    if (typeof balasan === "number") return new Response("{}", { status: balasan });
    const tool_calls = balasan.alat && [
      {
        id: `panggilan-${permintaan.length}`,
        type: "function",
        function: { name: balasan.alat[0], arguments: JSON.stringify(balasan.alat[1]) },
        extra_content: { google: { thought_signature: "ttd" } },
      },
    ];
    return Response.json({ choices: [{ message: { content: balasan.teks ?? null, tool_calls } }] });
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const berurutan = (...daftar: Balasan[]) => () => daftar.shift() ?? { teks: "habis" };
const input = { pelangganId: "pelanggan-a", pesan: "ada brownies?" };

describe("agen toko", () => {
  it("diam selama chat menunggu balasan penjual", async () => {
    naskah = berurutan({ teks: "halo" });
    const isi = isiMemori({ pelanggan: [pelangganContoh({ perlu_dibalas: true })] });
    const hasil = await layaniPelanggan({ penyimpanan: penyimpananMemori(isi), penyedia: [gemini] }, input);
    expect(hasil.balasan).toBeNull();
    expect(permintaan).toHaveLength(0);
  });

  it("mencatat jejak dan tidak menggandakan pesan terakhir", async () => {
    naskah = berurutan({ alat: ["cari_produk", { kata_kunci: "brownies" }] }, { teks: "Ada, Kak." });
    const isi = isiMemori({
      produk: [produkContoh()],
      pesan: [
        {
          id: "1",
          pelanggan_id: "pelanggan-a",
          arah: "masuk",
          isi: input.pesan,
          wa_message_id: null,
          status_kirim: "diterima",
          dibuat_pada: "",
        },
      ],
    });
    const hasil = await layaniPelanggan({ penyimpanan: penyimpananMemori(isi), penyedia: [gemini] }, input);
    expect(hasil.balasan).toBe("Ada, Kak.");
    expect(isi.jejak).toMatchObject([{ agen: "toko", alat: "cari_produk", pelanggan_id: "pelanggan-a" }]);
    expect(permintaan[0].body.messages.filter((p) => p.role === "user")).toHaveLength(1);
  });

  it("pindah ke Groq di tengah jalan tanpa membawa data khusus Gemini", async () => {
    let panggilanGemini = 0;
    naskah = (url) => {
      if (url.startsWith(groq.url)) return { teks: "Ada, Kak." };
      panggilanGemini += 1;
      return panggilanGemini === 1 ? { alat: ["cari_produk", { kata_kunci: "" }] } : 429;
    };
    const isi = isiMemori({ produk: [produkContoh()] });
    const hasil = await layaniPelanggan({ penyimpanan: penyimpananMemori(isi), penyedia: [gemini, groq] }, input);
    expect(hasil.balasan).toBe("Ada, Kak.");
    expect(JSON.stringify(permintaan[1].body)).toContain("thought_signature");
    expect(permintaan.at(-1)!.url).toContain(groq.url);
    expect(JSON.stringify(permintaan.at(-1)!.body)).not.toContain("thought_signature");
  });

  it.each([
    ["semua model gagal", () => 500 as Balasan],
    ["agen berputar terus", () => ({ alat: ["cari_produk", { kata_kunci: "" }] }) as Balasan],
  ])("meneruskan ke penjual kalau %s", async (_, naskahnya) => {
    naskah = naskahnya;
    const isi = isiMemori();
    const hasil = await layaniPelanggan({ penyimpanan: penyimpananMemori(isi), penyedia: [gemini, groq] }, input);
    expect(hasil.balasan).toContain("teruskan");
    expect(isi.pelanggan[0].perlu_dibalas).toBe(true);
    expect(permintaan.length).toBeLessThanOrEqual(6);
  });

  it("menegur model yang mengaku mengajukan tanpa memanggil alat", async () => {
    const draf = pesananContoh();
    naskah = berurutan(
      { teks: "Pesanan sudah saya ajukan ya Kak." },
      { alat: ["ajukan_pesanan", { pesanan_id: draf.id }] },
      { teks: "Pesanan sudah saya ajukan ya Kak." },
    );
    const isi = isiMemori({ pesanan: [draf] });
    const sekarang = new Date("2027-01-04T03:00:00Z");
    await layaniPelanggan({ penyimpanan: penyimpananMemori(isi), penyedia: [gemini], sekarang }, input);
    expect(draf.status).toBe("menunggu");
    expect(permintaan).toHaveLength(3);
  });

  it("memberi tahu model kalau argumen atau nama alat salah, lalu lanjut", async () => {
    naskah = berurutan({ alat: ["setujui_pesanan", {}] }, { alat: ["cek_stok", { jumlah: 0 }] }, { teks: "Maaf Kak." });
    const isi = isiMemori();
    const hasil = await layaniPelanggan({ penyimpanan: penyimpananMemori(isi), penyedia: [gemini] }, input);
    expect(hasil.balasan).toBe("Maaf Kak.");
    expect(isi.jejak.map((j) => (j.hasil as { error: { code: string } }).error.code)).toEqual([
      "tidak_ditemukan",
      "masukan_tidak_valid",
    ]);
  });
});

describe("agen pendamping", () => {
  const isiPersiapan = () => isiMemori({ toko: tokoContoh({ nama: null, status: "persiapan" }), pelanggan: [] });

  it("mengembalikan tombol pilihan dan yang tersimpan", async () => {
    naskah = berurutan(
      { alat: ["simpan_profil", { nama: "Dapur Rani" }] },
      { alat: ["beri_pilihan", { pilihan: ["Brownies", "Bolu"] }] },
      { teks: "Kue apa yang paling laku?" },
    );
    const isi = isiPersiapan();
    const hasil = await dampingiPenjual(
      { penyimpanan: penyimpananMemori(isi), penyedia: [gemini] },
      { tokoId: "toko-a", pesan: "dapur rani" },
    );
    expect(hasil).toEqual({
      balasan: "Kue apa yang paling laku?",
      pilihan: ["Brownies", "Bolu"],
      tersimpan: ["Nama toko: Dapur Rani"],
    });
  });

  it("tetap membalas dengan ramah kalau semua model gagal", async () => {
    naskah = () => 503;
    const hasil = await dampingiPenjual(
      { penyimpanan: penyimpananMemori(isiPersiapan()), penyedia: [gemini, groq] },
      { tokoId: "toko-a", pesan: "halo" },
    );
    expect(hasil.balasan).toContain("gangguan");
    expect(hasil.balasan).not.toMatch(/HTTP|503|error/i);
  });
});
