"use client";

import { ArrowLeft, ChevronDown } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import { Gelembung } from "@/components/chat/gelembung";
import { FotoPesan } from "@/components/chat/foto-pesan";
import { TeksBertautan } from "@/components/chat/teks-bertautan";
import { LabelPercobaan, LabelStatus } from "@/components/label-status";
import { Isian, IsianPanjang, IsianPilih } from "@/components/ui/isian";
import { Gagal, Memuat, PesanGalat } from "@/components/ui/keadaan";
import { TautanTombol, Tombol } from "@/components/ui/tombol";
import { rupiah, waktuRingkas, waktuTerima } from "@/lib/format";
import { kalimatJejak } from "@/lib/kalimat-jejak";
import { api, kirim } from "@/lib/klien/api";
import { useAksi } from "@/lib/klien/use-aksi";
import { usePesananLangsung } from "@/lib/klien/use-pesanan-langsung";
import type { PesananDetail, RevisiPesanan, Toko } from "@/lib/tipe";
import { BuktiPembayaran } from "./bukti-pembayaran";

const JEDA_PERIKSA_MS = 10_000;
const ALASAN_CEPAT = ["Tanggalnya sudah penuh", "Bahannya sedang habis", "Toko sedang libur"];

type Aksi = "setujui" | "tolak" | "siap" | "selesai" | "kirim-nota" | "kirim-instruksi" | "tangani-kiriman";

function Keputusan({ pesanan, onBerubah }: { pesanan: PesananDetail; onBerubah: (isi: PesananDetail) => Promise<unknown> }) {
  const [menolak, setMenolak] = useState(false);
  const [alasan, setAlasan] = useState("");
  const { sibuk, galat, jalankan } = useAksi();
  const lakukan = (aksi: Aksi, isi?: object) =>
    void jalankan(async () => {
      const body = { versi: pesanan.versi ?? 1, ...(aksi === "kirim-nota" && { terbit_ulang: false }), ...isi };
      await onBerubah(await kirim<PesananDetail>("POST", `/api/pesanan/${pesanan.id}/${aksi}`, body));
    });
  const adaNota = pesanan.status === "selesai" && pesanan.pembayaran?.status === "lunas" && pesanan.pelanggan.kanal !== "uji";
  const bisaInstruksi =
    pesanan.status === "disetujui" &&
    pesanan.pembayaran?.metode === "di_muka" &&
    ["belum_ditagih", "menunggu_bayar", "perlu_cek"].includes(pesanan.pembayaran.status);
  const revisiTerbuka = pesanan.revisi?.some((r) => r.status === "diusulkan") ?? false;
  const batalTerbuka = pesanan.kasus?.some((k) => k.jenis === "pembatalan" && k.status === "terbuka") ?? false;
  const sengketaTerbuka = pesanan.kasus?.some((k) => k.jenis === "sengketa_dana" && k.status === "terbuka") ?? false;

  return (
    <div className="space-y-4">
      <PesanGalat>{galat}</PesanGalat>
      {pesanan.gangguan_kiriman && (
        <div className="space-y-3 rounded-xl border p-4">
          <p>Periksa percakapan pelanggan. Pengiriman {adaNota ? "nota" : "instruksi pembayaran"} belum terkonfirmasi.</p>
          {!pesanan.kasus?.some((k) => k.jenis === "jadwal" && k.status === "terbuka") && (
            <Tombol ragam="garis" disabled={sibuk} className="w-full" onClick={() => {
              if (window.confirm("Sudah diperiksa dan pesan memang belum diterima?")) {
                lakukan("tangani-kiriman", { aksi: "konfirmasi_tidak_terkirim" });
              }
            }}>
              Konfirmasi gagal dan kirim lagi
            </Tombol>
          )}
          {!adaNota && (
            <Tombol ragam="bahaya" disabled={sibuk} className="w-full" onClick={() => {
              if (window.confirm("Batalkan pesanan dan lepaskan stok? Periksa juga dana masuk.")) {
                lakukan("tangani-kiriman", { aksi: "batalkan" });
              }
            }}>
              Batalkan pesanan
            </Tombol>
          )}
        </div>
      )}
      {pesanan.status === "menunggu" && revisiTerbuka && (
        <p className="rounded-xl bg-lembut p-4">Ada usulan perubahan yang menunggu keputusan pelanggan. Persetujuan pesanan ditahan sampai usulan diterapkan atau dibuang.</p>
      )}
      {pesanan.status === "menunggu" && batalTerbuka && (
        <p className="rounded-xl bg-lembut p-4">Ada permintaan pembatalan yang perlu diputuskan di bawah.</p>
      )}
      {pesanan.status === "menunggu" && !menolak && !revisiTerbuka && !batalTerbuka && (
        <div className="grid grid-cols-[1fr_2fr] gap-3">
          <Tombol ragam="bahaya" disabled={sibuk} onClick={() => setMenolak(true)}>
            Tolak
          </Tombol>
          <Tombol ragam="terima" disabled={sibuk} onClick={() => lakukan("setujui")}>
            {sibuk ? "Mohon tunggu" : "Terima pesanan"}
          </Tombol>
        </div>
      )}
      {pesanan.status === "menunggu" && menolak && (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            lakukan("tolak", { alasan });
          }}
        >
          <IsianPanjang
            label="Kenapa ditolak?"
            required
            maxLength={300}
            value={alasan}
            onChange={(e) => setAlasan(e.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            {ALASAN_CEPAT.map((a) => (
              <Tombol key={a} ragam="garis" onClick={() => setAlasan(a)}>
                {a}
              </Tombol>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Tombol ragam="garis" onClick={() => setMenolak(false)}>
              Kembali
            </Tombol>
            <Tombol type="submit" ragam="bahaya" disabled={sibuk || !alasan.trim()}>
              Tolak pesanan
            </Tombol>
          </div>
        </form>
      )}
      {pesanan.status === "diproses" && !batalTerbuka && (
        <Tombol disabled={sibuk} onClick={() => lakukan("siap")} className="w-full">
          {pesanan.cara_terima === "antar" ? "Siap dikirim" : "Siap diambil"}
        </Tombol>
      )}
      {(pesanan.status === "siap_diambil" || pesanan.status === "siap_dikirim") && !batalTerbuka && sengketaTerbuka && (
        <p className="rounded-xl bg-lembut p-4">
          Pembayaran sedang ditahan karena ada kendala. Konfirmasi pembayaran beres di bawah sebelum menyelesaikan pesanan.
        </p>
      )}
      {(pesanan.status === "siap_diambil" || pesanan.status === "siap_dikirim") && !batalTerbuka && !sengketaTerbuka && (
        <Tombol disabled={sibuk} onClick={() => lakukan("selesai")} className="w-full">
          {pesanan.cara_terima === "antar" ? "Sudah diantar" : "Sudah diambil"}
        </Tombol>
      )}
      {bisaInstruksi && !pesanan.gangguan_kiriman && (
        <Tombol ragam="garis" disabled={sibuk} onClick={() => lakukan("kirim-instruksi")} className="w-full">
          Kirim ulang instruksi bayar
        </Tombol>
      )}
      {adaNota && !pesanan.gangguan_kiriman && (
        <div className="grid grid-cols-2 gap-3">
          <Tombol ragam="garis" disabled={sibuk} onClick={() => lakukan("kirim-nota")}>
            Kirim ulang nota
          </Tombol>
          <Tombol
            ragam="garis"
            disabled={sibuk}
            onClick={() => {
              if (window.confirm("Cabut tautan nota lama dan buat tautan nota baru?")) {
                lakukan("kirim-nota", { terbit_ulang: true });
              }
            }}
          >
            Terbitkan ulang nota
          </Tombol>
        </div>
      )}
      {adaNota && (
        <TautanTombol ragam="garis" href={`/api/pesanan/${pesanan.id}/nota`} className="w-full">
          Lihat nota
        </TautanTombol>
      )}
    </div>
  );
}

type BarisRincian = {
  nama_produk?: string;
  jumlah?: number;
  harga_satuan?: number;
  detail?: Record<string, string>;
};

function RevisiTerkini({ revisi }: { revisi: RevisiPesanan }) {
  const rincian = revisi.rincian as { item?: BarisRincian[]; total?: number; ongkir?: number };
  const label =
    revisi.status === "diusulkan"
      ? "Usulan perubahan menunggu jawaban pelanggan"
      : revisi.status === "diterapkan"
        ? "Usulan perubahan diterapkan"
        : "Usulan perubahan dibuang";
  return (
    <div className="my-4 space-y-3 rounded-2xl border border-garis-tegas p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">{label}</p>
        <p className="text-sm text-redup">Versi usulan {revisi.versi_dasar}</p>
      </div>
      <ul className="space-y-2 text-sm">
        {(rincian.item ?? []).map((item, indeks) => (
          <li key={`${item.nama_produk ?? "item"}-${indeks}`}>
            <p>
              {item.jumlah ?? 0} × {item.nama_produk ?? "Kue"}
            </p>
            {Object.entries(item.detail ?? {}).map(([nama, isi]) => (
              <p key={nama} className="text-redup">
                {nama}: {isi}
              </p>
            ))}
          </li>
        ))}
      </ul>
      <p className="flex justify-between gap-4 font-semibold">
        Total usulan <span className="tabular-nums">{rupiah(rincian.total ?? 0)}</span>
      </p>
      <p className="text-sm text-redup">Dibuat {waktuRingkas(revisi.dibuat_pada)}</p>
    </div>
  );
}

type KeputusanBatal = "tolak" | "jadwal_ulang" | "batalkan";

function PembatalanPenjual({
  pesanan,
  onBerubah,
}: {
  pesanan: PesananDetail;
  onBerubah: (isi: PesananDetail) => Promise<unknown>;
}) {
  const kasus = pesanan.kasus?.find((k) => k.jenis === "pembatalan" && k.status === "terbuka");
  const [keputusan, setKeputusan] = useState<KeputusanBatal>("tolak");
  const [alasan, setAlasan] = useState("");
  const [tanggal, setTanggal] = useState(pesanan.tanggal_ambil.slice(0, 10));
  const [jam, setJam] = useState(pesanan.jam_ambil?.slice(0, 5) ?? "");
  const [pesanId, setPesanId] = useState("");
  const [dana, setDana] = useState(String(pesanan.pembayaran?.dana_diterima ?? 0));
  const [refund, setRefund] = useState("0");
  const { sibuk, galat, jalankan } = useAksi();
  if (!kasus) return null;

  const masuk = pesanan.pesan.filter((p) => p.arah === "masuk");
  const kirimKeputusan = () =>
    void jalankan(async () => {
      if (keputusan === "batalkan" && !window.confirm("Batalkan pesanan, lepaskan stok/slot, dan hentikan pekerjaan?")) {
        return;
      }
      const isi =
        keputusan === "tolak"
          ? { keputusan, alasan }
          : keputusan === "jadwal_ulang"
            ? { keputusan, alasan, tanggal_ambil: tanggal, jam_ambil: jam, pesan_persetujuan_id: pesanId }
            : {
                keputusan,
                alasan,
                dana_diterima: Number(dana) || 0,
                nominal_refund: Number(refund) || 0,
              };
      await onBerubah(
        await kirim<PesananDetail>("POST", `/api/pesanan/${pesanan.id}/pembatalan`, {
          versi: pesanan.versi ?? 1,
          ...isi,
        }),
      );
    });

  return (
    <div className="mt-4 space-y-4 rounded-2xl border border-bahaya/40 p-4">
      <div>
        <p className="font-semibold">Permintaan pembatalan pelanggan</p>
        <p className="text-sm text-redup">Diminta {waktuRingkas(kasus.dibuat_pada)}. Pilih keputusan untuk versi pesanan ini.</p>
      </div>
      <PesanGalat>{galat}</PesanGalat>
      <IsianPilih label="Keputusan" value={keputusan} onChange={(e) => setKeputusan(e.target.value as KeputusanBatal)}>
        <option value="tolak">Tolak pembatalan</option>
        <option value="jadwal_ulang">Jadwalkan ulang</option>
        <option value="batalkan">Batalkan pesanan</option>
      </IsianPilih>
      <IsianPanjang label="Alasan untuk pelanggan" required maxLength={300} value={alasan} onChange={(e) => setAlasan(e.target.value)} />
      {keputusan === "jadwal_ulang" && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Isian label="Tanggal baru" type="date" required value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
            <Isian label="Jam baru" type="time" required value={jam} onChange={(e) => setJam(e.target.value)} />
          </div>
          <IsianPilih label="Pesan persetujuan pelanggan" required value={pesanId} onChange={(e) => setPesanId(e.target.value)}>
            <option value="">Pilih pesan pelanggan</option>
            {masuk.map((p) => (
              <option key={p.id} value={p.id}>
                {waktuRingkas(p.dibuat_pada)} — {p.isi.slice(0, 80)}
              </option>
            ))}
          </IsianPilih>
          <p className="text-sm text-redup">Pesan yang dipilih harus menyebut tanggal dan jam baru.</p>
        </>
      )}
      {keputusan === "batalkan" && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Isian label="Dana diterima" type="number" min={0} required value={dana} onChange={(e) => setDana(e.target.value)} />
            <Isian label="Nominal refund" type="number" min={0} required value={refund} onChange={(e) => setRefund(e.target.value)} />
          </div>
          <p className="text-sm text-redup">Refund dicatat sebagai kewajiban tertunda; transfer tidak dilakukan otomatis. Isi 0 bila tidak ada refund.</p>
        </>
      )}
      <Tombol
        ragam={keputusan === "batalkan" ? "bahaya" : "utama"}
        disabled={sibuk || !alasan.trim() || (keputusan === "jadwal_ulang" && (!tanggal || !jam || !pesanId))}
        className="w-full"
        onClick={kirimKeputusan}
      >
        {sibuk ? "Mohon tunggu" : "Kirim keputusan"}
      </Tombol>
    </div>
  );
}

function PemeriksaanPembayaran({
  pesanan,
  onBerubah,
}: {
  pesanan: PesananDetail;
  onBerubah: (isi: PesananDetail) => Promise<unknown>;
}) {
  const [alasanBukti, setAlasanBukti] = useState("");
  const [alasanKait, setAlasanKait] = useState("");
  const [alasanSengketa, setAlasanSengketa] = useState("");
  const { sibuk, galat, jalankan } = useAksi();

  const kandidat = pesanan.kandidat_bukti ?? [];
  const utama = pesanan.bukti[0];
  const bisaPeriksa =
    Boolean(utama) &&
    utama.status !== "cocok" &&
    ((pesanan.status === "disetujui" &&
      ["menunggu_bayar", "memeriksa", "perlu_cek"].includes(pesanan.pembayaran?.status ?? "")) ||
      (pesanan.status === "dibatalkan" && pesanan.alasan_batal === "waktu_habis" && utama.tepat_waktu === true));
  const sengketaAktif = pesanan.kasus?.find((k) => k.jenis === "sengketa_dana" && k.status === "terbuka");
  const bisaSengketa = ["disetujui", "diproses", "siap_diambil", "siap_dikirim"].includes(pesanan.status);

  if (!kandidat.length && !bisaPeriksa && !bisaSengketa) return null;

  return (
    <div className="mt-4 space-y-4">
      <PesanGalat>{galat}</PesanGalat>
      {kandidat.map((k) => (
        <div key={k.pesan_id} className="space-y-3 rounded-2xl border border-garis-tegas p-4">
          <p className="font-semibold">Foto bukti belum terikat</p>
          <p className="text-sm text-redup">Dikirim {waktuRingkas(k.dikirim_pada)} ({k.alasan.replaceAll("_", " ")})</p>
          {k.foto_url && (
            <a href={k.foto_url} target="_blank" rel="noreferrer" className="inline-block text-sm font-semibold underline">
              Buka foto bukti
            </a>
          )}
          <Isian label="Alasan keputusan" maxLength={300} value={alasanKait} onChange={(e) => setAlasanKait(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <Tombol
              ragam="garis"
              disabled={sibuk || !alasanKait.trim()}
              onClick={() =>
                void jalankan(async () => {
                  await onBerubah(
                    await kirim<PesananDetail>("POST", `/api/pesanan/${pesanan.id}/kaitkan-bukti`, {
                      versi: pesanan.versi ?? 1,
                      pesan_id: k.pesan_id,
                      keputusan: "keluarkan",
                      alasan: alasanKait,
                    }),
                  );
                })
              }
            >
              Bukan pesanan ini
            </Tombol>
            <Tombol
              ragam="terima"
              disabled={sibuk || !alasanKait.trim()}
              onClick={() =>
                void jalankan(async () => {
                  await onBerubah(
                    await kirim<PesananDetail>("POST", `/api/pesanan/${pesanan.id}/kaitkan-bukti`, {
                      versi: pesanan.versi ?? 1,
                      pesan_id: k.pesan_id,
                      keputusan: "kaitkan",
                      alasan: alasanKait,
                    }),
                  );
                })
              }
            >
              Kaitkan ke pesanan
            </Tombol>
          </div>
        </div>
      ))}

      {bisaPeriksa && utama && (
        <div className="space-y-3 rounded-2xl border border-garis-tegas p-4">
          <p className="font-semibold">Pemeriksaan bukti manual</p>
          <Isian label="Alasan pemeriksaan" maxLength={300} value={alasanBukti} onChange={(e) => setAlasanBukti(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <Tombol
              ragam="bahaya"
              disabled={sibuk || !alasanBukti.trim()}
              onClick={() =>
                void jalankan(async () => {
                  await onBerubah(
                    await kirim<PesananDetail>("POST", `/api/pesanan/${pesanan.id}/periksa-bukti`, {
                      versi: pesanan.versi ?? 1,
                      bukti_id: utama.id,
                      keputusan: "tolak",
                      alasan: alasanBukti,
                    }),
                  );
                })
              }
            >
              Tolak bukti
            </Tombol>
            <Tombol
              ragam="terima"
              disabled={sibuk || !alasanBukti.trim()}
              onClick={() =>
                void jalankan(async () => {
                  await onBerubah(
                    await kirim<PesananDetail>("POST", `/api/pesanan/${pesanan.id}/periksa-bukti`, {
                      versi: pesanan.versi ?? 1,
                      bukti_id: utama.id,
                      keputusan: "terima",
                      alasan: alasanBukti,
                    }),
                  );
                })
              }
            >
              Terima bukti
            </Tombol>
          </div>
        </div>
      )}

      {bisaSengketa &&
        (sengketaAktif ? (
          <div className="space-y-3 rounded-2xl bg-kunyit-muda/70 p-4">
            <div>
              <p className="font-semibold text-tinta">Pembayaran sedang ditahan</p>
              <p className="mt-1 text-sm text-redup">Kendala: {sengketaAktif.alasan}</p>
            </div>
            <Isian
              label="Catatan penyelesaian"
              placeholder="Contoh: Uang sudah masuk dan sesuai"
              maxLength={300}
              value={alasanSengketa}
              onChange={(e) => setAlasanSengketa(e.target.value)}
            />
            <Tombol
              ragam="utama"
              disabled={sibuk || !alasanSengketa.trim()}
              className="w-full"
              onClick={() =>
                void jalankan(async () => {
                  await onBerubah(
                    await kirim<PesananDetail>("POST", `/api/pesanan/${pesanan.id}/sengketa`, {
                      versi: pesanan.versi ?? 1,
                      keputusan: "tutup",
                      alasan: alasanSengketa,
                    }),
                  );
                  setAlasanSengketa("");
                })
              }
            >
              Pembayaran sudah beres
            </Tombol>
          </div>
        ) : (
          <details className="akordeon-faq group rounded-2xl bg-kertas">
            <summary className="flex min-h-12 list-none items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left [&::-webkit-details-marker]:hidden">
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-tinta">Ada kendala pembayaran?</span>
                <span className="block text-xs text-redup">Uang belum masuk atau nominal tidak sesuai</span>
              </span>
              <span
                aria-hidden
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-putih text-redup transition-colors group-open:bg-lembut group-open:text-beri"
              >
                <ChevronDown className="size-4 transition-transform duration-200 group-open:rotate-180" />
              </span>
            </summary>
            <div className="space-y-3 px-4 pb-4">
              <p className="text-xs leading-relaxed text-redup">
                Tahan dulu pesanan ini kalau uang transfer belum masuk atau jumlahnya kurang, supaya tidak tercatat
                lunas sebelum beres.
              </p>
              <Isian
                label="Ceritakan kendalanya"
                placeholder="Contoh: Uang transfer belum masuk ke rekening"
                maxLength={300}
                value={alasanSengketa}
                onChange={(e) => setAlasanSengketa(e.target.value)}
              />
              <Tombol
                ragam="garis"
                disabled={sibuk || !alasanSengketa.trim()}
                className="w-full"
                onClick={() =>
                  void jalankan(async () => {
                    await onBerubah(
                      await kirim<PesananDetail>("POST", `/api/pesanan/${pesanan.id}/sengketa`, {
                        versi: pesanan.versi ?? 1,
                        keputusan: "buka",
                        alasan: alasanSengketa,
                      }),
                    );
                    setAlasanSengketa("");
                  })
                }
              >
                Tahan pesanan
              </Tombol>
            </div>
          </details>
        ))}
    </div>
  );
}

function RefundPenjual({
  pesanan,
  onBerubah,
}: {
  pesanan: PesananDetail;
  onBerubah: (isi: PesananDetail) => Promise<unknown>;
}) {
  const [nominal, setNominal] = useState("");
  const [dana, setDana] = useState(
    String(
      pesanan.pembayaran?.dana_diterima ??
        (pesanan.pembayaran?.status === "lunas" ? pesanan.pembayaran.nominal : 0),
    ),
  );
  const [alasanAjukan, setAlasanAjukan] = useState("");
  const [bukaForm, setBukaForm] = useState(false);
  const [transferPada, setTransferPada] = useState(() => new Date().toISOString().slice(0, 16));
  const [foto, setFoto] = useState<File | null>(null);
  const [alasanBatal, setAlasanBatal] = useState("");
  const { sibuk, galat, jalankan } = useAksi();

  const daftar = pesanan.refund ?? [];
  const bisaAjukan = (pesanan.status === "selesai" || pesanan.status === "dibatalkan") && Boolean(pesanan.pembayaran);
  if (!bisaAjukan && daftar.length === 0) return null;

  return (
    <div className="mt-4 space-y-4">
      <PesanGalat>{galat}</PesanGalat>
      {daftar.map((r) => (
        <div key={r.id} className="space-y-3 rounded-2xl border border-garis-tegas p-4">
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-semibold tabular-nums">Refund {rupiah(r.nominal)}</p>
            <span className="text-sm text-redup">
              {r.status === "menunggu_bukti"
                ? "Menunggu bukti transfer"
                : r.status === "tercatat"
                  ? "Sudah ditransfer"
                  : "Dibatalkan"}
            </span>
          </div>
          <p className="text-sm text-redup">Alasan: {r.alasan}</p>
          {r.transfer_pada && <p className="text-sm text-redup">Ditransfer {waktuRingkas(r.transfer_pada)}</p>}
          {r.foto_url && (
            <a href={r.foto_url} target="_blank" rel="noreferrer" className="inline-block text-sm font-semibold underline">
              Buka bukti transfer refund
            </a>
          )}
          {r.status === "menunggu_bukti" && (
            <div className="space-y-3 border-t border-garis pt-3">
              <Isian
                label="Waktu transfer"
                type="datetime-local"
                value={transferPada}
                onChange={(e) => setTransferPada(e.target.value)}
              />
              <label className="block space-y-1 text-sm">
                <span className="font-semibold">Foto bukti transfer</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setFoto(e.target.files?.[0] ?? null)}
                  className="block w-full text-sm"
                />
              </label>
              <Tombol
                ragam="terima"
                disabled={sibuk || !foto || !transferPada}
                className="w-full"
                onClick={() =>
                  void jalankan(async () => {
                    if (!foto) return;
                    const form = new FormData();
                    form.set("versi", String(pesanan.versi ?? 1));
                    form.set("transfer_pada", new Date(transferPada).toISOString());
                    form.set("foto", foto);
                    await onBerubah(await kirim<PesananDetail>("POST", `/api/pesanan/${pesanan.id}/refund/${r.id}/bukti`, form));
                  })
                }
              >
                Catat bukti transfer refund
              </Tombol>
              <Isian label="Alasan batal refund" maxLength={300} value={alasanBatal} onChange={(e) => setAlasanBatal(e.target.value)} />
              <Tombol
                ragam="garis"
                disabled={sibuk || !alasanBatal.trim()}
                className="w-full"
                onClick={() =>
                  void jalankan(async () => {
                    await onBerubah(
                      await kirim<PesananDetail>("POST", `/api/pesanan/${pesanan.id}/refund/${r.id}/batal`, {
                        versi: pesanan.versi ?? 1,
                        alasan: alasanBatal,
                      }),
                    );
                  })
                }
              >
                Batalkan kewajiban refund
              </Tombol>
            </div>
          )}
        </div>
      ))}

      {bisaAjukan && !bukaForm && (
        <Tombol ragam="garis" className="w-full" onClick={() => setBukaForm(true)}>
          Catat pengembalian dana (jika pembeli telanjur bayar)
        </Tombol>
      )}

      {bisaAjukan && bukaForm && (
        <div className="space-y-3 rounded-2xl border border-garis-tegas p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold">Catat pengembalian dana</p>
            <button type="button" onClick={() => setBukaForm(false)} className="text-xs font-semibold text-redup hover:text-tinta">
              Tutup
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Isian label="Dana diterima" type="number" min={1} value={dana} onChange={(e) => setDana(e.target.value)} />
            <Isian label="Nominal refund" type="number" min={1} value={nominal} onChange={(e) => setNominal(e.target.value)} />
          </div>
          <Isian label="Alasan refund" maxLength={300} value={alasanAjukan} onChange={(e) => setAlasanAjukan(e.target.value)} />
          <Tombol
            ragam="garis"
            disabled={sibuk || !(Number(nominal) > 0) || !(Number(dana) > 0) || !alasanAjukan.trim()}
            className="w-full"
            onClick={() =>
              void jalankan(async () => {
                await onBerubah(
                  await kirim<PesananDetail>("POST", `/api/pesanan/${pesanan.id}/refund`, {
                    versi: pesanan.versi ?? 1,
                    nominal: Number(nominal),
                    dana_diterima: Number(dana),
                    alasan: alasanAjukan,
                  }),
                );
                setBukaForm(false);
              })
            }
          >
            Buat kewajiban refund
          </Tombol>
        </div>
      )}
    </div>
  );
}

export function DetailPesanan({ id }: { id: string }) {
  const { data, error, mutate } = useSWR(`/api/pesanan/${id}`, api<PesananDetail>, { refreshInterval: JEDA_PERIKSA_MS });
  const toko = useSWR("/api/toko-saya", api<Toko>);
  usePesananLangsung(data?.toko_id);

  if (error && !data) return <Gagal galat={error} onUlang={() => void mutate()} />;
  if (!data) return <Memuat baris={4} />;

  const langkah = data.jejak.flatMap((j) => {
    const kalimat = kalimatJejak(j, data.item);
    return kalimat ? [{ id: j.id, kalimat }] : [];
  });

  return (
    <>
      <Link href="/dashboard" className="-ml-1 inline-flex min-h-12 items-center gap-2 text-redup hover:text-beri">
        <ArrowLeft aria-hidden className="size-5" />
        Semua pesanan
      </Link>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-4xl font-bold tracking-[-0.02em]">{data.kode}</h1>
        <LabelStatus status={data.status} />
        <span className="text-sm text-redup">Versi {data.versi ?? 1}</span>
        {data.pelanggan.kanal === "uji" && <LabelPercobaan />}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section aria-label="Isi pesanan" className="self-start rounded-3xl bg-putih p-6">
          <p className="text-redup">{data.cara_terima === "antar" ? "Diantar" : "Diambil di toko"}</p>
          <p className="mt-1 font-serif text-2xl">{waktuTerima(data)}</p>
          {data.alamat_antar && <p className="mt-2">{data.alamat_antar}</p>}
          <ul className="mt-6 divide-y divide-garis border-y border-garis">
            {data.item.map((item) => (
              <li key={item.id} className="flex justify-between gap-4 py-4">
                <div>
                  <p className="text-lg font-semibold">
                    {item.jumlah} × {item.nama_produk}
                  </p>
                  {Object.entries(item.detail).map(([nama, isi]) => (
                    <p key={nama} className="first-letter:uppercase">
                      {nama}: {isi}
                    </p>
                  ))}
                </div>
                <p className="shrink-0 tabular-nums">{rupiah(item.harga_satuan * item.jumlah)}</p>
              </li>
            ))}
            {data.ongkir > 0 && (
              <li className="flex justify-between gap-4 py-4">
                Ongkir <span className="tabular-nums">{rupiah(data.ongkir)}</span>
              </li>
            )}
          </ul>
          <p className="flex items-baseline justify-between py-5 text-xl font-semibold">
            Total <span className="tabular-nums">{rupiah(data.total)}</span>
          </p>
          {data.catatan && <p className="pb-5">Catatan: {data.catatan}</p>}
          {data.alasan_tolak && <p className="pb-5">Alasan ditolak: {data.alasan_tolak}</p>}
          {data.revisi?.[0] && <RevisiTerkini revisi={data.revisi[0]} />}
          {(data.bukti.length > 0 || (toko.data?.cara_bayar === "di_muka" && (data.status === "menunggu" || data.status === "disetujui"))) && (
            <BuktiPembayaran bukti={data.bukti} />
          )}
          <Keputusan pesanan={data} onBerubah={(isi) => mutate(isi, { revalidate: false })} />
          <PemeriksaanPembayaran pesanan={data} onBerubah={(isi) => mutate(isi, { revalidate: false })} />
          <PembatalanPenjual pesanan={data} onBerubah={(isi) => mutate(isi, { revalidate: false })} />
          <RefundPenjual pesanan={data} onBerubah={(isi) => mutate(isi, { revalidate: false })} />
        </section>

        <section className="rounded-3xl bg-putih p-6">
          <h2 className="font-serif text-2xl">Chat pembeli</h2>
          <div className="mt-4 max-h-[28rem] space-y-3 overflow-y-auto rounded-2xl bg-lembut p-4">
            {data.pesan.map((p) => (
              <Gelembung key={p.id} milikSaya={p.arah === "keluar"} waktu={waktuRingkas(p.dibuat_pada)}>
                <FotoPesan url={p.foto_url} />
                <TeksBertautan>{p.isi}</TeksBertautan>
              </Gelembung>
            ))}
          </div>
          {langkah.length > 0 && (
            <>
              <h2 className="mt-10 font-serif text-2xl">Yang dikerjakan AI</h2>
              <ol className="mt-4 divide-y divide-garis border-y border-garis">
                {langkah.map((l) => (
                  <li key={l.id} className="py-3">
                    {l.kalimat}
                  </li>
                ))}
              </ol>
            </>
          )}
        </section>
      </div>
    </>
  );
}
