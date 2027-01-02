import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dampingiPenjual } from "../agen-pendamping";
import { layaniPelanggan } from "../agen-toko";
import type { Penyedia } from "../model";
import { isiMemori, pelangganContoh, penyimpananMemori, pesanContoh, pesananContoh, produkContoh, tokoContoh } from "./penyimpanan-memori";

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
  it.each(["mau lihat menu dan harga", "Kak, boleh liat menunya?", "daftar harga", "ada kue apa aja?"])(
    "menjawab katalog aktif tanpa model atau eskalasi: %s", async (pesan) => {
      const isi = isiMemori({ produk: [
        produkContoh({ stok: 0 }),
        produkContoh({ nama: "Bolu", harga: 65000, cara_jual: "preorder", stok: 0 }),
        produkContoh({ nama: "Rahasia", aktif: false }),
      ] });
      const hasil = await layaniPelanggan({ jedaMs: 0, penyimpanan: penyimpananMemori(isi), penyedia: [] }, { ...input, pesan });
      expect(hasil.balasan).toContain("Brownies: Rp50.000 (habis)");
      expect(hasil.balasan).toContain("Bolu: Rp65.000 (preorder)");
      expect(hasil.balasan).not.toContain("Rahasia");
      expect(hasil.kejadian).toBeUndefined();
      expect(isi.pelanggan[0].perlu_dibalas).toBe(false);
    },
  );

  it("memperkenalkan AI di DM meski katalog kosong", async () => {
    const isi = isiMemori({ pelanggan: [pelangganContoh({ kanal: "instagram" })] });
    const hasil = await layaniPelanggan({ jedaMs: 0, penyimpanan: penyimpananMemori(isi), penyedia: [] }, { ...input, pesan: "menu" });
    expect(hasil.balasan).toContain("asisten AI");
    expect(hasil.balasan).toContain("Belum ada menu");
  });

  it("tidak mengabaikan pertanyaan alergi dalam rangkaian permintaan menu", async () => {
    const pesan = "ada yang bebas kacang?";
    const isi = isiMemori({ pesan: [pesanContoh({ isi: "lihat menu" }), pesanContoh({ isi: pesan })] });
    naskah = berurutan({ teks: "Perlu konfirmasi bahan, Kak." });
    await layaniPelanggan({ jedaMs: 0, penyimpanan: penyimpananMemori(isi), penyedia: [gemini] }, { ...input, pesan });
    expect(permintaan[0].body.messages.at(-1)?.content).toBe("lihat menu\nada yang bebas kacang?");
  });

  it("diam selama chat menunggu balasan penjual", async () => {
    naskah = berurutan({ teks: "halo" });
    const isi = isiMemori({ pelanggan: [pelangganContoh({ perlu_dibalas: true })] });
    const hasil = await layaniPelanggan({ jedaMs: 0, penyimpanan: penyimpananMemori(isi), penyedia: [gemini] }, input);
    expect(hasil.balasan).toBeNull();
    expect(permintaan).toHaveLength(0);
  });

  it("mencatat jejak dan tidak menggandakan pesan terakhir", async () => {
    naskah = berurutan({ alat: ["cek_stok", { produk_id: "Brownies", jumlah: 1 }] }, { teks: "Ada, Kak." });
    const isi = isiMemori({
      produk: [produkContoh()],
      pesan: [pesanContoh({ isi: input.pesan })],
    });
    const hasil = await layaniPelanggan({ jedaMs: 0, penyimpanan: penyimpananMemori(isi), penyedia: [gemini] }, input);
    expect(hasil.balasan).toBe("Ada, Kak.");
    expect(isi.jejak).toMatchObject([{ agen: "toko", alat: "cek_stok", pelanggan_id: "pelanggan-a" }]);
    expect(permintaan[0].body.messages.filter((p) => p.role === "user")).toHaveLength(1);
  });

  it.each([
    ["instagram", false, true],
    ["instagram", true, false],
    ["web", false, false],
  ] as const)("di kanal %s, sudah pernah dibalas %s, memperkenalkan diri sebagai AI: %s", async (kanal, pernah, kenalan) => {
    naskah = berurutan({ teks: "Ada, Kak." });
    const sebelumnya = pernah ? [pesanContoh({ arah: "keluar", isi: "Halo" })] : [];
    const isi = isiMemori({
      pelanggan: [pelangganContoh({ kanal })],
      pesan: [...sebelumnya, pesanContoh({ isi: input.pesan })],
    });
    const hasil = await layaniPelanggan({ jedaMs: 0, penyimpanan: penyimpananMemori(isi), penyedia: [gemini] }, input);
    expect(hasil.balasan?.includes("asisten AI")).toBe(kenalan);
    expect(hasil.balasan?.endsWith("Ada, Kak.")).toBe(true);
  });

  it("menggabungkan chat beruntun menjadi satu balasan", async () => {
    naskah = berurutan({ teks: "Siap Kak." });
    const isi = isiMemori({ pesan: [pesanContoh({ arah: "keluar", isi: "Ada yang bisa dibantu?" })] });
    const kirim = (pesan: string) => {
      isi.pesan.push(pesanContoh({ isi: pesan }));
      return layaniPelanggan(
        { penyimpanan: penyimpananMemori(isi), penyedia: [gemini], jedaMs: 60 },
        { pelangganId: "pelanggan-a", pesan },
      );
    };
    const jawaban: Promise<{ balasan: string | null }>[] = [];
    for (const pesan of ["kak", "brownies ada ga", "eh 2 deng"]) {
      jawaban.push(kirim(pesan));
      await new Promise((lanjut) => setTimeout(lanjut, 15));
    }
    expect((await Promise.all(jawaban)).map((j) => j.balasan)).toEqual([null, null, "Siap Kak."]);
    expect(permintaan).toHaveLength(1);
    expect(permintaan[0].body.messages.at(-1)?.content).toBe("kak\nbrownies ada ga\neh 2 deng");
  });

  it.each([
    [30, 1, false],
    [31, 0, true],
  ])("dengan %i chat dalam sejam memanggil model %i kali", async (jumlah, dipanggil, diteruskan) => {
    naskah = berurutan({ teks: "Ada, Kak." });
    const lama = pesanContoh({ dibuat_pada: "2027-01-04T01:00:00.000Z" });
    const isi = isiMemori({
      pesan: [lama, ...Array.from({ length: jumlah }, () => pesanContoh({ isi: input.pesan }))],
    });
    const sekarang = new Date("2027-01-04T03:30:00Z");
    const hasil = await layaniPelanggan(
      { penyimpanan: penyimpananMemori(isi), penyedia: [gemini], sekarang, jedaMs: 0 },
      input,
    );
    expect(permintaan).toHaveLength(dipanggil);
    expect(isi.pelanggan[0].perlu_dibalas).toBe(diteruskan);
    expect(hasil.balasan?.includes("owner")).toBe(diteruskan);
  });

  it("pindah ke Groq di tengah jalan tanpa membawa data khusus Gemini", async () => {
    let panggilanGemini = 0;
    naskah = (url) => {
      if (url.startsWith(groq.url)) return { teks: "Ada, Kak." };
      panggilanGemini += 1;
      return panggilanGemini === 1 ? { alat: ["cek_stok", { produk_id: "Brownies", jumlah: 1 }] } : 429;
    };
    const isi = isiMemori({ produk: [produkContoh()] });
    const hasil = await layaniPelanggan({ jedaMs: 0, penyimpanan: penyimpananMemori(isi), penyedia: [gemini, groq] }, input);
    expect(hasil.balasan).toBe("Ada, Kak.");
    expect(JSON.stringify(permintaan[1].body)).toContain("thought_signature");
    expect(permintaan.at(-1)!.url).toContain(groq.url);
    expect(JSON.stringify(permintaan.at(-1)!.body)).not.toContain("thought_signature");
  });

  it.each([
    ["semua model gagal", () => 500 as Balasan],
    ["agen berputar terus", () => ({ alat: ["cek_stok", { produk_id: "Brownies", jumlah: 1 }] }) as Balasan],
  ])("meneruskan ke penjual kalau %s", async (_, naskahnya) => {
    naskah = naskahnya;
    const isi = isiMemori();
    const hasil = await layaniPelanggan({ jedaMs: 0, penyimpanan: penyimpananMemori(isi), penyedia: [gemini, groq] }, input);
    expect(hasil.balasan).toContain("owner");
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
    await layaniPelanggan({ jedaMs: 0, penyimpanan: penyimpananMemori(isi), penyedia: [gemini], sekarang }, input);
    expect(draf.status).toBe("menunggu");
    expect(permintaan).toHaveLength(3);
  });

  it("menjalankan ulang perintah yang hanya ditulis model sebagai teks", async () => {
    const mentah = "Saya teruskan ya Kak.vcall:default_api:teruskan_ke_pemilik{alasan:alergi}";
    naskah = berurutan(
      { teks: mentah },
      { teks: mentah },
      { alat: ["teruskan_ke_pemilik", { alasan: "alergi" }] },
      { teks: "Saya teruskan ke owner ya Kak." },
    );
    const isi = isiMemori();
    const hasil = await layaniPelanggan({ jedaMs: 0, penyimpanan: penyimpananMemori(isi), penyedia: [gemini] }, input);
    expect(hasil).toMatchObject({ balasan: "Saya teruskan ke owner ya Kak.", kejadian: "perlu_dibalas" });
    expect(isi.pelanggan[0].perlu_dibalas).toBe(true);
  });

  it("menyambungkan ke owner kalau model terus menulis perintah sebagai teks", async () => {
    naskah = () => ({ teks: "default_api:teruskan_ke_pemilik{alasan:alergi}" });
    const isi = isiMemori();
    const hasil = await layaniPelanggan({ jedaMs: 0, penyimpanan: penyimpananMemori(isi), penyedia: [gemini] }, input);
    expect(hasil.balasan).not.toContain("default_api");
    expect(isi.pelanggan[0].perlu_dibalas).toBe(true);
  });

  it("mencoba lagi sebelum menyerah kalau semua model sedang penuh", async () => {
    naskah = berurutan(503, 429, { teks: "Ada, Kak." });
    const isi = isiMemori();
    const hasil = await layaniPelanggan(
      { jedaMs: 0, penyimpanan: penyimpananMemori(isi), penyedia: [gemini, groq] },
      input,
    );
    expect(hasil.balasan).toBe("Ada, Kak.");
    expect(isi.pelanggan[0].perlu_dibalas).toBe(false);
  });

  it("memberi tahu model kalau argumen atau nama alat salah, lalu lanjut", async () => {
    naskah = berurutan({ alat: ["setujui_pesanan", {}] }, { alat: ["cek_stok", { jumlah: 0 }] }, { teks: "Maaf Kak." });
    const isi = isiMemori();
    const hasil = await layaniPelanggan({ jedaMs: 0, penyimpanan: penyimpananMemori(isi), penyedia: [gemini] }, input);
    expect(hasil.balasan).toBe("Maaf Kak.");
    expect(isi.jejak.map((j) => (j.hasil as { error: { code: string } }).error.code)).toEqual([
      "tidak_ditemukan",
      "masukan_tidak_valid",
    ]);
  });
});

describe("pembayaran di muka", () => {
  const toko = tokoContoh({ cara_bayar: "di_muka", rekening: "BCA 123", nama_penerima: "Rani", qris_url: "https://uji/qris.png" });
  const draf = () =>
    pesananContoh({
      id: "p1",
      kode: "JL-0001",
      tanggal_ambil: "2099-01-05",
      item: [
        { id: "i", pesanan_id: "p1", produk_id: "brownies", nama_produk: "Brownies", harga_satuan: 50_000, cara_jual: "siap", jumlah: 1, detail: {} },
      ],
    });
  const jalankan = (ubah: Parameters<typeof isiMemori>[0]) =>
    layaniPelanggan(
      { jedaMs: 0, penyimpanan: penyimpananMemori(isiMemori({ produk: [produkContoh({ id: "brownies" })], ...ubah })), penyedia: [gemini] },
      input,
    );

  it("mengajukan pesanan di muka tanpa mengirim tagihan sebelum penjual menerima", async () => {
    naskah = berurutan({ alat: ["ajukan_pesanan", { pesanan_id: "p1" }] }, { teks: "Owner cek dulu ya, Kak." });
    const hasil = await jalankan({ toko, pesanan: [draf()] });
    expect(hasil.balasan).not.toContain("BCA 123");
    expect(hasil).toMatchObject({ fotoUrl: undefined, kejadian: "pesanan_baru" });
  });

  it("membuang tagihan karangan model supaya nomor rekening selalu dari toko", async () => {
    const karangan = "Owner cek dulu ya, Kak.\n\nPembayaran JL-0001: Rp1.000\nTransfer: BCA 999";
    naskah = berurutan({ alat: ["ajukan_pesanan", { pesanan_id: "p1" }] }, { teks: karangan });
    const { balasan } = await jalankan({ toko, pesanan: [draf()] });
    expect(balasan).not.toContain("BCA 999");
    expect(balasan).not.toMatch(/Pembayaran JL-0001/);
  });

  it("langsung mengabari owner kalau dibayar saat diambil", async () => {
    naskah = berurutan({ alat: ["ajukan_pesanan", { pesanan_id: "p1" }] }, { teks: "Pesanan menunggu owner." });
    const hasil = await jalankan({ toko: tokoContoh({ cara_bayar: "saat_ambil" }), pesanan: [draf()] });
    expect(hasil).toMatchObject({ balasan: "Pesanan menunggu owner.", kejadian: "pesanan_baru", fotoUrl: undefined });
  });

  it.each(["cocok", "belum_dicek"] as const)("tidak menagih atau membatalkan pesanan yang buktinya %s", async (status) => {
    naskah = berurutan(
      { alat: ["kirim_tagihan", { pesanan_id: "p1" }] },
      { alat: ["batalkan_pesanan", { kode: "JL-0001", versi: 1 }] },
      { teks: "Owner sedang mengecek, Kak." },
    );
    const pesanan = { ...draf(), status: "menunggu" as const, bukti: [{ status }] };
    const { balasan } = await jalankan({ toko, pesanan: [pesanan] });
    expect(pesanan.status).toBe("menunggu");
    expect(balasan).not.toContain("BCA 123");
    expect(permintaan[0].body.messages[0].content).toMatch(/JL-0001.*jangan menagih lagi/);
  });
});

describe("agen pendamping", () => {
  const isiPersiapan = () => isiMemori({ toko: tokoContoh({ nama: null, status: "persiapan" }), pelanggan: [] });

  it("mengembalikan tombol pilihan dan yang tersimpan", async () => {
    naskah = berurutan(
      { alat: ["simpan_profil", { nama: "Dapur Rani" }] },
      { alat: ["beri_pilihan", { pilihan: ["Brownies", "Bolu"] }] },
      { teks: "Kue apa yang paling laku?\n\nTombol: Brownies; Bolu" },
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
