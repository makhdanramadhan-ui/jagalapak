// Input hanya dari "supabase status -o json" milik stack sementara.
import "./lokal.mjs";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { setTimeout as jeda } from "node:timers/promises";
import { createClient } from "@supabase/supabase-js";

const kandidat = process.argv[2] === "kandidat";
const url = "http://127.0.0.1:57421";
let tahap = "konfigurasi";
const klien = [];
function cek(ok) {
  if (!ok) throw new Error("pemeriksaan gagal");
}
async function hasil(permintaan) {
  const { data, error } = await permintaan;
  if (error) {
    const kode = String(error.code ?? error.status ?? "");
    if (/^[A-Z0-9_]{1,20}$/i.test(kode)) console.error("Kode", kode);
    throw new Error("permintaan gagal");
  }
  return data;
}
function mulai(nama) {
  tahap = nama;
  console.log("Menguji", nama);
}
function buat(kunci) {
  const client = createClient(url, kunci, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (target, init) => {
      cek(new URL(target).origin === url);
      return fetch(target, { ...init, redirect: "error", signal: AbortSignal.timeout(15000) });
    } },
  });
  klien.push(client);
  return client;
}

async function pantau(client, tabel, daftar, siap, tokoId) {
  await new Promise((ok, gagal) => {
    const batas = setTimeout(gagal, 20000);
    client.channel("lokal-" + tabel).on("postgres_changes", {
      event: "INSERT", schema: "public", table: tabel,
    }, ({ new: baris }) => {
      if (tabel === "pelanggan" && baris.id_kanal?.startsWith("sinkron-") && baris.toko_id === tokoId) {
        siap.add(tokoId);
      } else {
        daftar.push(baris.id);
      }
    }).subscribe((status) => {
      console.log("Kanal", tabel, status);
      if (status === "SUBSCRIBED") { clearTimeout(batas); ok(); }
      if (["CHANNEL_ERROR", "TIMED_OUT"].includes(status)) { clearTimeout(batas); gagal(); }
    });
  });
}

async function uji() {
  const config = JSON.parse(readFileSync(0, "utf8").replace(/^\uFEFF/, ""));
  cek(["main", "kandidat"].includes(process.argv[2]));
  cek(config.API_URL === url && config.ANON_KEY && config.SERVICE_ROLE_KEY);
  cek(!process.env.VERCEL && !process.env.NEXT_PUBLIC_SUPABASE_URL && !process.env.SUPABASE_SERVICE_ROLE_KEY);
  const admin = buat(config.SERVICE_ROLE_KEY);
  const anonim = buat(config.ANON_KEY);
  const pemilik = [buat(config.ANON_KEY), buat(config.ANON_KEY)];
  const id = randomUUID().slice(0, 8);
  const toko = [];
  mulai("PostgREST anonim ditolak");
  const respons = await anonim.from("toko").select("id");
  cek([401, 403].includes(respons.status));
  mulai("Auth daftar, login, trigger toko dan katalog");
  for (const [i, sesi] of pemilik.entries()) {
    const akun = { email: `uji-${id}-${i}@example.com`, password: randomUUID() };
    const { user } = await hasil(sesi.auth.signUp(akun));
    const masuk = await hasil(sesi.auth.signInWithPassword(akun));
    cek(masuk.user.id === user.id);
    const baris = await hasil(sesi.from("toko").select("id,pemilik_id,status").single());
    cek(baris.pemilik_id === user.id && baris.status === "persiapan");
    const slug = `uji-${id}-${i}`;
    const produk = await hasil(admin.from("produk").insert({
      toko_id: baris.id, nama: "Bolu " + i, harga: 15000, stok: 5, cara_jual: "siap",
    }).select("id").single());
    await hasil(admin.from("toko").update({
      nama: "Toko Uji " + i, slug, minimal_hari_pesan: 1, status: "aktif",
      ...(kandidat ? { cara_bayar: "saat_ambil", ongkir: 5000 } : {}),
    }).eq("id", baris.id).select("id").single());
    toko.push({ id: baris.id, slug, produk: produk.id });
  }
  mulai("RLS dan relasi produk dua toko");
  for (const [i, sesi] of pemilik.entries()) {
    const data = await hasil(sesi.from("toko").select("slug,produk(id)").single());
    cek(data.slug === toko[i].slug && data.produk.length === 1 && data.produk[0].id === toko[i].produk);
    const lain = await hasil(sesi.from("produk").select("id").eq("toko_id", toko[1-i].id));
    cek(lain.length === 0);
    const ubah = await sesi.from("toko").update({nama: "Ditolak"}).eq("id", toko[1-i].id);
    cek(ubah.status === 403);
  }
  mulai("Storage foto publik dan batas unggah pemilik");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
  const path = toko[0].id + "/uji.png";
  const opsi = { contentType: "image/png" };
  const tolak = await pemilik[0].storage.from("foto").upload(path, png, opsi);
  if (tolak.error) console.log("Unggah pemilik, HTTP", Number(tolak.error.status), "status API", Number(tolak.error.statusCode));
  cek(tolak.error && (/policy|unauthorized|permission|access denied/i.test(tolak.error.message) || Number(tolak.error.statusCode) === 403));
  mulai("unggah foto server");
  await hasil(admin.storage.from("foto").upload(path, png, opsi));
  mulai("unduh foto publik");
  const foto = await fetch(url + "/storage/v1/object/public/foto/" + path, { redirect: "error" });
  console.log("Foto publik, HTTP", foto.status);
  cek(foto.ok && png.equals(Buffer.from(await foto.arrayBuffer())));
  if (kandidat) {
    mulai("Storage bukti privat");
    await hasil(admin.storage.from("bukti").upload(path, png, opsi));
    const rahasia = await pemilik[1].storage.from("bukti").download(path);
    cek(rahasia.error && [400, 403, 404].includes(Number(rahasia.error.status)));
    const publik = await fetch(url + "/storage/v1/object/public/bukti/" + path, { redirect: "error" });
    cek([400, 403, 404].includes(publik.status));
    const bukti = await hasil(admin.storage.from("bukti").download(path));
    cek(png.equals(Buffer.from(await bukti.arrayBuffer())));
  }
  mulai("Realtime dua pemilik, pelanggan dan pesanan");
  const event = pemilik.map(() => ({ pelanggan: [], pesanan: [] }));
  const siap = new Set();
  await Promise.all(pemilik.flatMap((sesi, i) =>
    Object.keys(event[i]).map((t) => pantau(sesi, t, event[i][t], siap, toko[i].id))));
  // Pada boot pertama kanal dapat SUBSCRIBED sebelum replikasi Postgres mengalir.
  // Hanya abaikan penanda milik sendiri. Event toko lain akan menggagalkan uji isolasi.
  mulai("kesiapan aliran Realtime");
  for (let i = 0; i < 20 && siap.size < toko.length; i++) {
    await hasil(admin.from("pelanggan").insert(toko.filter((t) => !siap.has(t.id)).map((t) => ({
      toko_id: t.id, kanal: "web", id_kanal: "sinkron-" + randomUUID(),
    }))));
    await jeda(2000);
  }
  cek(siap.size === toko.length);
  mulai("sisip pelanggan dan pesanan");
  for (const t of toko) {
    const pembeli = await hasil(admin.from("pelanggan").insert({
      toko_id: t.id, kanal: "web", id_kanal: randomUUID(),
    }).select("id").single());
    t.pelanggan = pembeli.id;
    const draf = await hasil(admin.from("pesanan").insert({
      toko_id: t.id, pelanggan_id: pembeli.id, total: kandidat ? 35000 : 30000,
      tanggal_ambil: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
      ...(kandidat ? { jam_ambil: "10:00", cara_terima: "antar", alamat_antar: "Jalan Uji", ongkir: 5000 } : {}),
    }).select("id").single());
    t.pesanan = draf.id;
  }
  mulai("jumlah event Realtime per toko");
  for (let i = 0; i < 250 && event.some((e) => !e.pelanggan.length || !e.pesanan.length); i++) await jeda(100);
  await jeda(500);
  console.log("Jumlah event", event.map((e) => [e.pelanggan.length, e.pesanan.length]));
  for (const [i, e] of event.entries()) {
    for (const tabel of ["pelanggan", "pesanan"]) {
      cek(e[tabel].length === 1 && e[tabel][0] === toko[i][tabel]);
    }
  }
  mulai("relasi item, jadwal, persetujuan RPC dan stok");
  for (const [i, t] of toko.entries()) {
    await hasil(admin.from("pesanan_item").insert({ pesanan_id: t.pesanan, produk_id: t.produk, jumlah: 2 }));
    await hasil(admin.from("pesanan").update({ status: "menunggu" }).eq("id", t.pesanan));
    const args = { p_toko_id: t.id, p_pesanan_id: t.pesanan };
    const akses = await pemilik[i].rpc("setujui_pesanan", args);
    cek(akses.status === 403 || akses.status === 404);
    await hasil(admin.rpc("setujui_pesanan", args));
    const kolom = "id,total,status,pelanggan!inner(kanal),item:pesanan_item!inner(jumlah,cara_jual)";
    const jadwal = await hasil(pemilik[i].from("pesanan").select(kolom + (kandidat ? ",ongkir,bukti:bukti_bayar(status)" : ""))
      .eq("status", "disetujui").neq("pelanggan.kanal", "uji").single());
    cek(jadwal.id === t.pesanan && jadwal.item.length === 1 && jadwal.item[0].jumlah === 2);
    cek(jadwal.total === (kandidat ? 35000 : 30000));
    if (kandidat) cek(jadwal.ongkir === 5000 && jadwal.bukti.length === 0);
    const stok = await hasil(admin.from("produk").select("stok").eq("id", t.produk).single());
    cek(stok.stok === 3);
  }
  console.log("Lulus Supabase lokal", process.argv[2]);
}
try {
  await uji();
} catch (err) {
  console.error("Gagal pada", tahap, err?.name, err?.stack?.match(/supabase-lokal.mjs:\d+/)?.[0]);
  process.exitCode = 1;
} finally {
  await Promise.allSettled(klien.map((c) => c.removeAllChannels()));
  for (const c of klien) await c.realtime.disconnect();
}
