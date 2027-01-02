import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { POST } from "@/app/api/pemicu/route";
import { dbServer } from "@/lib/db/klien";
import { bacaNota, pelangganDari } from "@/lib/db/publik";
import { kirimUlangNota, selesaikanPesanan, setujuiPesanan, siapkanPesanan } from "@/lib/db/pesanan";
import { rpcV2, type HasilPesanan } from "@/lib/db/v2";
import { prosesKiriman } from "@/lib/kiriman";

vi.mock("server-only", () => ({}));
const tugas = vi.hoisted(() => [] as (() => Promise<void>)[]);
vi.mock("next/server", () => ({ after: (f: () => Promise<void>) => tugas.push(f) }));
vi.mock("@/lib/db", () => ({}));
vi.mock("@/lib/notifikasi", () => ({ kabariPenjual: vi.fn() }));
vi.mock("@/lib/agen", () => ({ jalankanAgen: vi.fn() }));
vi.mock("@/lib/agen/model", () => ({ penyediaDariEnv: () => ({}), ModelTidakTersedia: Error }));
vi.mock("@/lib/agen/penglihatan", () => ({ lihatGambar: async () => ({ nomor_referensi: "uji" }) }));
vi.mock("@/lib/agen/bukti-bayar", () => ({
  nilaiBukti: () => ({ cocok: true, temuan: [] }), PERINTAH_BACA_BUKTI: "", skemaBacaan: {},
}));

const proyek = process.env.PROYEK_UJI;
const api = "http://127.0.0.1:57421";
if (!proyek || !/^kuelola-p1-[a-z0-9]+$/.test(proyek) || process.env.NEXT_PUBLIC_SUPABASE_URL !== api) {
  throw new Error("Wajib proyek sementara lokal");
}
const sql = (input: string) => execFileSync("docker", ["exec", "-i", "supabase_db_" + proyek,
  "psql", "-XqAt", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "postgres"],
  { input, encoding: "utf8", windowsHide: true, stdio: "pipe" }).trim();
const asli = globalThis.fetch;
const kiriman: string[] = [];
let masuk: object[] = [];
let gagal = false;
vi.stubEnv("IG_ACCESS_TOKEN", "tiruan");
vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (url.origin === api) return asli(input, init);
  if (url.hostname === "cdn.invalid") return new Response(new Uint8Array([255,216,255,1]));
  if (url.hostname !== "graph.facebook.com") throw new Error("Jaringan eksternal dilarang");
  if (url.pathname.endsWith("/conversations")) return Response.json({ data: [{ messages: { data: masuk } }] });
  if (gagal) return new Response("", { status: 429 });
  kiriman.push(JSON.parse(String(init?.body)).message.text);
  return Response.json({ message_id: randomUUID() });
});

async function cron() {
  const key = sql("select kunci from private.pemicu");
  const req = new Request("http://localhost/api/pemicu", { method: "POST", headers: { "x-pemicu": key } });
  expect((await POST(req)).status).toBe(200);
  await Promise.all(tugas.splice(0).map((f) => f()));
}

it("pesanan → dua pekerja → DM tepat waktu sesudah timeout → selesai dan nota", async () => {
  const uid = randomUUID();
  const akun = String(Date.now());
  const toko = sql(`
    insert into auth.users(id) values ('${uid}');
    update public.toko set nama='Bolu', slug='bolu-${akun}', deskripsi='uji', alamat='Kota',
      jam_buka='08.00-17.00', minimal_hari_pesan=1, kapasitas_harian=1, ig_account_id='${akun}',
      cara_bayar='di_muka',rekening='BCA 123',nama_penerima='Uji' where pemilik_id='${uid}' returning id;
  `);
  const produk = sql(`insert into public.produk(toko_id,nama,harga,cara_jual,stok)
    values('${toko}','Bolu',50000,'siap',10) returning id; update public.toko set status='aktif' where id='${toko}'`);
  const penerima = randomUUID();
  const c = await pelangganDari(toko, "instagram", penerima, "Pembeli");
  const dasar = { p_toko_id: toko, p_aktor: "pelanggan:" + c.id };
  const draf = await rpcV2<HasilPesanan>("simpan_draf_v2", {
    ...dasar, p_kunci: randomUUID(), p_pelanggan_id: c.id, p_tanggal_ambil: new Date(Date.now()+86400000*4).toISOString().slice(0,10),
    p_jam_ambil: null, p_cara_terima: "ambil", p_alamat_antar: null, p_catatan: null,
    p_item: [{ produk_id: produk, jumlah: 2, detail: {} }],
  }, "Draf");
  const id = draf.id;
  await rpcV2("ajukan_pesanan_v2", { ...dasar, p_kunci: randomUUID(), p_pesanan_id: id, p_versi: 1 }, "Ajukan");
  const p = await setujuiPesanan(toko, id, 2);
  expect(p.pembayaran?.status).toBe("belum_ditagih");
  const job = `from private.pekerjaan where toko_id='${toko}'`;
  gagal = true;
  await Promise.all([prosesKiriman(), prosesKiriman()]);
  expect(sql("select status,coba " + job)).toBe("siap|1");
  expect(sql(`select kedaluwarsa_pada is null from public.pembayaran where pesanan_id='${id}'`)).toBe("t");
  gagal = false;
  sql(`update private.pekerjaan set tersedia_pada=now() where toko_id='${toko}'`);
  await Promise.all([cron(), prosesKiriman()]);
  expect(kiriman.filter((x) => x.includes("3 jam"))).toHaveLength(1);
  expect(sql(`select extract(epoch from kedaluwarsa_pada-instruksi_terkirim_pada)::int
    from public.pembayaran where pesanan_id='${id}'`)).toBe("10800");
  sql(`update public.pembayaran set instruksi_terkirim_pada='2026-12-30 08:05:00+07',
    kedaluwarsa_pada='2026-12-30 11:05:00+07' where pesanan_id='${id}'`);
  await cron();
  expect(sql(`select status from public.pesanan where id='${id}'`)).toBe("dibatalkan");
  // Cron melihat DM dalam jendela polling dengan waktu kirim asli.
  const horloge = vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-12-30T11:05:03+07:00"));
  const mid = randomUUID();
  masuk = [{ id: mid, created_time: "2026-12-30T11:04:58+0700", from: { id: penerima },
    attachments: { data: [{ image_data: { url: "https://cdn.invalid/a.jpg" } }] } }];
  await cron();
  await cron();
  horloge.mockRestore();
  masuk = [];
  expect(sql(`select count(*) from public.bukti_bayar b join public.pesan m on b.pesan_id=m.id
    where b.pesanan_id='${id}' and m.id_pesan_kanal='${mid}' and b.dikirim_pada=m.waktu_kanal and b.tepat_waktu`)).toBe("1");
  expect(sql(`select status from public.pesanan where id='${id}'`)).toBe("diproses");
  expect(sql(`select stok from public.produk where id='${produk}'`)).toBe("8");
  const omzet = () => sql(`select count(*) from public.mutasi_penjualan where pesanan_id='${id}'`);
  expect(omzet()).toBe("0");
  const siap = await siapkanPesanan(toko, id, Number(sql(`select versi from public.pesanan where id='${id}'`)));
  const selesai = await selesaikanPesanan(toko, id, siap.versi!);
  expect(selesai.pembayaran?.status).toBe("lunas");
  expect(selesai.nota_terkirim).toBe(false);
  const tokenLama = sql(`select token_nota from public.pesanan where id='${id}'`);
  gagal = true;
  await cron();
  expect((await bacaNota(tokenLama))?.nota_terkirim).toBe(false);
  expect(sql("select status,coba " + job + " and jenis='kirim_nota'")).toBe("siap|1");
  gagal = false;
  sql(`update private.pekerjaan set tersedia_pada=now() where toko_id='${toko}' and jenis='kirim_nota'`);
  await Promise.all([cron(), prosesKiriman()]);
  expect(kiriman.filter((x) => x.includes("/nota/"))).toHaveLength(1);
  expect((await bacaNota(tokenLama))?.nota_terkirim).toBe(true);
  const key = randomUUID();
  await Promise.all([1,2].map(() => kirimUlangNota(toko, id, selesai.versi!, false, key)));
  await cron();
  expect(kiriman.filter((x) => x.includes("/nota/"))).toHaveLength(2);
  expect(omzet()).toBe("1");
  const baru = await kirimUlangNota(toko, id, selesai.versi!+1, true, randomUUID());
  expect(baru.nota_terkirim).toBe(false);
  await cron();
  expect(await bacaNota(tokenLama)).toBeNull();
  expect((await bacaNota(sql(`select token_nota from public.pesanan where id='${id}'`)))?.id).toBe(id);
  expect((await dbServer().from("notifikasi").select("id").eq("pesanan_id", id)).data?.length).toBeGreaterThan(1);
  const lain = randomUUID();
  await expect(kirimUlangNota(lain, id, baru.versi!, false, randomUUID())).rejects.toMatchObject({ code: "tidak_ditemukan" });
  sql(`update public.pesanan set perlu_rekonsiliasi=true where id='${id}'`);
  expect(sql(readFileSync("supabase/rekonsiliasi-baca.sql", "utf8"))).toContain("selesai|1|1|1|0|1|1|1|0");
});

it("dua Cron menangani interupsi setelah commit terima_bukti, walau tagihan belum jatuh tempo", async () => {
  const uid = randomUUID();
  const toko = sql(`
    insert into auth.users(id) values ('${uid}');
    update public.toko set nama='Kue',slug='tes-macet',deskripsi='uji',alamat='Kota',jam_buka='08.00-17.00',
      minimal_hari_pesan=1,kapasitas_harian=1,cara_bayar='di_muka',rekening='BCA 123',nama_penerima='Uji'
      where pemilik_id='${uid}' returning id;
  `);
  const produk = sql(`insert into public.produk(toko_id,nama,harga,cara_jual,stok)
    values('${toko}','Bolu',50000,'siap',10) returning id; update public.toko set status='aktif' where id='${toko}'`);
  const c = await pelangganDari(toko, "web", randomUUID());
  const { id } = await rpcV2<HasilPesanan>("simpan_draf_v2", {
    p_toko_id: toko, p_aktor: "pelanggan:" + c.id, p_pelanggan_id: c.id, p_kunci: randomUUID(),
    p_tanggal_ambil: new Date(Date.now()+86400000*4).toISOString().slice(0,10),
    p_jam_ambil: null, p_cara_terima: "ambil", p_alamat_antar: null, p_catatan: null,
    p_item: [{ produk_id: produk, jumlah: 2, detail: {} }],
  }, "Draf");
  const dasar = { p_toko_id: toko, p_pesanan_id: id, p_aktor: "pelanggan:" + c.id };
  await rpcV2("ajukan_pesanan_v2", { ...dasar, p_kunci: randomUUID(), p_versi: 1 }, "Ajukan");
  await setujuiPesanan(toko, id, 2);
  await cron();
  const pesan = sql(`insert into public.pesan(toko_id,pelanggan_id,arah,isi,status_kirim,foto_masuk)
    values('${toko}','${c.id}','masuk','Foto','diterima',true) returning id`);
  const { bukti_id } = await rpcV2<{ bukti_id: string }>("terima_bukti_v2", {
    ...dasar, p_versi: 4, p_kunci: randomUUID(), p_pesan_id: pesan, p_sidik: "c".repeat(64), p_foto: "uji/foto.jpg",
  }, "Terima bukti");
  // Tidak ada panggilan nilai_bukti_v2. Waktu penerimaan digeser hanya di DB sementara.
  const status = () => sql(`select status,kedaluwarsa_pada>now(),lunas_pada is null from public.pembayaran where pesanan_id='${id}'`);
  await cron();
  expect(status()).toBe("memeriksa|t|t");
  sql(`update public.bukti_bayar set diterima_pada=now()-interval '121 seconds' where id='${bukti_id}'`);
  await Promise.all([cron(), cron()]);
  await cron();
  expect(status()).toBe("perlu_cek|t|t");
  expect(sql(`select count(*) from public.notifikasi where pesanan_id='${id}' and kategori='periksa_bukti' and perlu_tindakan`)).toBe("1");
  expect(sql(`select status from public.reservasi where pesanan_id='${id}'`)).toBe("ditahan");
  expect(sql(`select status from public.bukti_bayar where id='${bukti_id}'`)).toBe("belum_dicek");
  expect(sql(`select stok from public.produk where id='${produk}'`)).toBe("10");
  expect(sql(`select count(*) from public.mutasi_penjualan where pesanan_id='${id}'`)).toBe("0");
});
