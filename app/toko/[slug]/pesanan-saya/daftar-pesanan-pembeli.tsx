"use client";

import { Clock, LogOut, MessageCircle, ShoppingBag } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import useSWR from "swr";
import { Isian } from "@/components/ui/isian";
import { Gagal, Memuat, PesanGalat } from "@/components/ui/keadaan";
import { TautanTombol, Tombol } from "@/components/ui/tombol";
import type { PesananPembeli } from "@/lib/db/pembeli";
import { rupiah, tanggalPanjang } from "@/lib/format";
import { api, kirim, pesanGalat } from "@/lib/klien/api";
import { labelBatasBatal } from "@/lib/pembeli";
import type { AkunPembeli, StatusPembayaran, StatusPesanan } from "@/lib/tipe";

type DataPesanan = {
  akun: AkunPembeli;
  batas_batal_menit: number | null;
  pesanan: PesananPembeli[];
};

const LABEL_STATUS: Record<StatusPesanan, { teks: string; warna: string }> = {
  draf: { teks: "Draf", warna: "bg-kertas text-redup" },
  menunggu: { teks: "Menunggu konfirmasi", warna: "bg-kunyit-muda text-kunyit" },
  disetujui: { teks: "Disetujui · Menunggu bayar", warna: "bg-mentega text-tinta" },
  diproses: { teks: "Sedang dibuat", warna: "bg-pandan-muda text-pandan" },
  siap_diambil: { teks: "Siap diambil", warna: "bg-pandan-muda text-pandan" },
  siap_dikirim: { teks: "Siap diantar", warna: "bg-pandan-muda text-pandan" },
  selesai: { teks: "Selesai", warna: "bg-pandan-muda text-pandan" },
  ditolak: { teks: "Ditolak", warna: "bg-bahaya-muda text-bahaya" },
  dibatalkan: { teks: "Dibatalkan", warna: "bg-bahaya-muda text-bahaya" },
};

const LABEL_BAYAR: Partial<Record<StatusPembayaran, string>> = {
  menunggu_bayar: "Menunggu pembayaran",
  memeriksa: "Bukti sedang diperiksa",
  perlu_cek: "Owner mengecek pembayaran",
  bukti_cocok: "Pembayaran cocok",
  lunas: "Lunas",
  saat_serah: "Bayar saat diambil",
  kedaluwarsa: "Waktu bayar habis",
};

export function DaftarPesananPembeli({ slug, namaToko }: { slug: string; namaToko: string }) {
  const router = useRouter();
  const { data, error, mutate } = useSWR(`/api/toko/${slug}/pesanan-saya`, api<DataPesanan>, {
    refreshInterval: 15_000,
  });
  const [bukaBatal, setBukaBatal] = useState<string | null>(null);
  const [bukaRefund, setBukaRefund] = useState<string | null>(null);
  const [alasan, setAlasan] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [sukses, setSukses] = useState<string | null>(null);

  async function prosesBatal(pesananId: string) {
    setSibuk(true);
    setGalat(null);
    setSukses(null);
    try {
      await kirim("POST", `/api/toko/${slug}/pesanan-saya/${pesananId}/batal`, { alasan });
      setBukaBatal(null);
      setAlasan("");
      setSukses("Pesanan berhasil dibatalkan.");
      await mutate();
    } catch (g) {
      setGalat(pesanGalat(g));
    } finally {
      setSibuk(false);
    }
  }

  async function prosesRefund(pesananId: string) {
    setSibuk(true);
    setGalat(null);
    setSukses(null);
    try {
      await kirim("POST", `/api/toko/${slug}/pesanan-saya/${pesananId}/refund`, { alasan });
      setBukaRefund(null);
      setAlasan("");
      setSukses("Permintaan refund sudah dikirim ke owner. Pantau balasannya di Chat.");
      await mutate();
    } catch (g) {
      setGalat(pesanGalat(g));
    } finally {
      setSibuk(false);
    }
  }

  async function keluar() {
    await kirim("DELETE", "/api/pembeli/akun").catch(() => {});
    router.replace(`/toko/${slug}`);
    router.refresh();
  }

  if (error) return <Gagal galat={error} onUlang={() => void mutate()} />;
  if (!data) return <Memuat />;

  const infoBatas = labelBatasBatal(data.batas_batal_menit);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-putih p-5 shadow-sm">
        <div>
          <p className="text-xs font-semibold tracking-wide text-redup uppercase">Akun Pembeli</p>
          <p className="font-serif text-xl font-bold text-toko">@{data.akun.username}</p>
          <p className="text-xs text-redup">
            {data.akun.email}
            {data.akun.telegram_chat_id ? " · Telegram terhubung" : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <TautanTombol ragam="toko" href={`/toko/${slug}/chat`}>
            <MessageCircle aria-hidden className="size-4" />
            Chat AI
          </TautanTombol>
          <Tombol ragam="garis" onClick={() => void keluar()}>
            <LogOut aria-hidden className="size-4" />
            Keluar
          </Tombol>
        </div>
      </div>

      {infoBatas && (
        <div className="flex items-center gap-2 rounded-2xl bg-putih/80 px-4 py-3 text-sm text-redup">
          <Clock aria-hidden className="size-4 shrink-0 text-toko" />
          <p>{infoBatas}</p>
        </div>
      )}

      <PesanGalat>{galat}</PesanGalat>
      {sukses && <div className="rounded-2xl bg-pandan-muda px-4 py-3 text-sm font-semibold text-pandan">{sukses}</div>}

      {data.pesanan.length === 0 ? (
        <div className="rounded-3xl bg-putih p-8 text-center shadow-sm">
          <ShoppingBag aria-hidden className="mx-auto size-10 text-redup/60" />
          <p className="mt-3 font-serif text-xl text-tinta">Belum ada pesanan di {namaToko}</p>
          <p className="mt-1 text-sm text-redup">Semua pesanan dari web maupun Telegram Anda akan muncul di sini.</p>
          <div className="mt-5 flex justify-center gap-2">
            <TautanTombol ragam="toko" href={`/toko/${slug}`}>
              Lihat Katalog
            </TautanTombol>
          </div>
        </div>
      ) : (
        <ul className="space-y-4">
          {data.pesanan.map((p) => {
            const st = LABEL_STATUS[p.status] ?? { teks: p.status, warna: "bg-kertas text-tinta" };
            const bayar = p.pembayaran ? LABEL_BAYAR[p.pembayaran.status] : null;
            return (
              <li key={p.id} className="space-y-4 rounded-3xl bg-putih p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-serif text-xl font-bold text-tinta">{p.kode}</p>
                    <p className="text-sm text-redup">
                      {p.cara_terima === "antar" ? "Diantar" : "Diambil di toko"} · {tanggalPanjang(p.tanggal_ambil)}
                      {p.jam_ambil ? `, ${p.jam_ambil.slice(0, 5)} WIB` : ""}
                    </p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${st.warna}`}>{st.teks}</span>
                </div>

                <ul className="divide-y divide-garis text-sm">
                  {p.item.map((i) => (
                    <li key={i.id} className="flex justify-between gap-3 py-2">
                      <span>
                        {i.jumlah} × {i.nama_produk}
                      </span>
                      <span className="font-semibold tabular-nums">{rupiah(i.harga_satuan * i.jumlah)}</span>
                    </li>
                  ))}
                  {p.ongkir > 0 && (
                    <li className="flex justify-between gap-3 py-2 text-redup">
                      <span>Ongkir</span>
                      <span className="tabular-nums">{rupiah(p.ongkir)}</span>
                    </li>
                  )}
                </ul>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-garis pt-3">
                  <div>
                    <p className="text-xs text-redup">{bayar ?? "Pembayaran"}</p>
                    <p className="text-lg font-bold text-toko tabular-nums">{rupiah(p.total)}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {p.bisa_batal ? (
                      <Tombol
                        ragam="garis"
                        onClick={() => {
                          setBukaRefund(null);
                          setAlasan("");
                          setBukaBatal(bukaBatal === p.id ? null : p.id);
                        }}
                      >
                        Batalkan pesanan
                      </Tombol>
                    ) : (
                      (p.status === "menunggu" || p.status === "disetujui") &&
                      p.alasan_tidak_bisa_batal && (
                        <span className="rounded-full bg-kertas px-3 py-1.5 text-xs text-redup">
                          {p.alasan_tidak_bisa_batal}
                        </span>
                      )
                    )}
                    {p.bisa_refund && (
                      <Tombol
                        ragam="garis"
                        onClick={() => {
                          setBukaBatal(null);
                          setAlasan("");
                          setBukaRefund(bukaRefund === p.id ? null : p.id);
                        }}
                      >
                        Ajukan refund
                      </Tombol>
                    )}
                  </div>
                </div>

                {p.bisa_batal && p.sisa_menit_batal !== undefined && (
                  <p className="text-xs text-redup">
                    Sisa waktu pembatalan: sekitar {p.sisa_menit_batal} menit lagi.
                  </p>
                )}

                {p.refund.length > 0 && (
                  <div className="space-y-1.5 rounded-2xl bg-kertas p-3 text-xs">
                    {p.refund.map((r) => (
                      <p key={r.id} className="text-tinta">
                        Refund {rupiah(r.nominal)} —{" "}
                        <span className="font-semibold">
                          {r.status === "tercatat"
                            ? "Sudah ditransfer"
                            : r.status === "menunggu_bukti"
                              ? "Sedang diproses owner"
                              : "Dibatalkan"}
                        </span>
                      </p>
                    ))}
                  </div>
                )}

                {bukaBatal === p.id && (
                  <div className="space-y-3 rounded-2xl border border-garis p-4">
                    <Isian
                      label="Alasan pembatalan (opsional)"
                      maxLength={300}
                      value={alasan}
                      onChange={(e) => setAlasan(e.target.value)}
                    />
                    <div className="flex gap-2">
                      <Tombol ragam="bahaya" disabled={sibuk} onClick={() => void prosesBatal(p.id)}>
                        {sibuk ? "Membatalkan..." : "Ya, batalkan pesanan"}
                      </Tombol>
                      <Tombol ragam="garis" onClick={() => setBukaBatal(null)}>
                        Tutup
                      </Tombol>
                    </div>
                  </div>
                )}

                {bukaRefund === p.id && (
                  <div className="space-y-3 rounded-2xl border border-garis p-4">
                    <Isian
                      label="Alasan pengajuan refund"
                      placeholder="Contoh: pesanan dibatalkan setelah transfer"
                      maxLength={300}
                      value={alasan}
                      onChange={(e) => setAlasan(e.target.value)}
                    />
                    <div className="flex gap-2">
                      <Tombol
                        ragam="toko"
                        disabled={sibuk || alasan.trim().length < 5}
                        onClick={() => void prosesRefund(p.id)}
                      >
                        {sibuk ? "Mengirim..." : "Kirim permintaan refund"}
                      </Tombol>
                      <Tombol ragam="garis" onClick={() => setBukaRefund(null)}>
                        Tutup
                      </Tombol>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
