"use client";

import { ArrowLeft, MessageCircle } from "lucide-react";
import { use, useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import { Gelembung } from "@/components/chat/gelembung";
import { KolomTulis } from "@/components/chat/kolom-tulis";
import { FotoPesan } from "@/components/chat/foto-pesan";
import { TeksBertautan } from "@/components/chat/teks-bertautan";
import { useGulirBawah } from "@/components/chat/use-gulir-bawah";
import { LabelPercobaan } from "@/components/label-status";
import { Gagal, Kosong, Memuat, PesanGalat } from "@/components/ui/keadaan";
import { waktuRingkas } from "@/lib/format";
import { api, kirim } from "@/lib/klien/api";
import { adalahHasilPasti, ambilAtauBuatKunciTertunda, hapusKunciTertunda, sidikAksi } from "@/lib/klien/tertunda";
import { useAksi } from "@/lib/klien/use-aksi";
import type { Kanal, Percakapan } from "@/lib/tipe";

const ALAMAT = "/api/percakapan";
const JEDA_PERIKSA_MS = 8000;

const BALASAN_CEPAT = ["Bisa Kak, tersedia", "Maaf, sedang habis", "Bisa pesan H-2 ya Kak"];

const KANAL_LABEL: Record<Exclude<Kanal, "uji">, { teks: string; gaya: string }> = {
  instagram: { teks: "Instagram", gaya: "bg-[#fce7f3] text-[#9d174d]" },
  whatsapp: { teks: "WhatsApp", gaya: "bg-pandan-muda text-pandan" },
  telegram: { teks: "Telegram", gaya: "bg-[#dff3fb] text-[#0c5c7c]" },
  web: { teks: "Web", gaya: "bg-[#e3edf7] text-[#2a5583]" },
};

function LabelKanal({ kanal }: { kanal: Kanal }) {
  if (kanal === "uji") return <LabelPercobaan />;
  const { teks, gaya } = KANAL_LABEL[kanal];
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${gaya}`}>{teks}</span>;
}

function namaPelanggan({ pelanggan }: Percakapan): string {
  return pelanggan.nama ?? (pelanggan.kanal === "uji" ? "Percobaan Anda" : `Pembeli ${pelanggan.id.slice(0, 4)}`);
}

function IsiPercakapan({
  percakapan,
  onTutup,
  onDibalas,
}: {
  percakapan: Percakapan;
  onTutup: () => void;
  onDibalas: () => Promise<unknown>;
}) {
  const { pelanggan, pesan } = percakapan;
  const { sibuk, galat, jalankan } = useAksi();
  const daftar = useGulirBawah<HTMLDivElement>(pesan.length);

  function kirimBalasan(isi: string) {
    const ruang = `balas:${pelanggan.toko_id}:${pelanggan.id}`;
    const kunci = ambilAtauBuatKunciTertunda(ruang, sidikAksi(isi.trim()));
    void jalankan(async () => {
      try {
        await kirim("POST", `${ALAMAT}/${pelanggan.id}/balas`, { isi }, kunci);
        hapusKunciTertunda(ruang, kunci);
        await onDibalas();
      } catch (g) {
        if (adalahHasilPasti(g)) hapusKunciTertunda(ruang, kunci);
        throw g;
      }
    });
  }

  return (
    <section
      aria-label={`Chat ${namaPelanggan(percakapan)}`}
      className="flex h-[calc(100dvh-12rem)] flex-col overflow-hidden rounded-3xl bg-putih md:h-[calc(100dvh-11rem)]"
    >
      <header className="flex flex-wrap items-center gap-2 border-b border-garis px-4 py-3">
        <button type="button" aria-label="Semua chat" onClick={onTutup} className="-ml-2 grid size-11 place-items-center lg:hidden">
          <ArrowLeft aria-hidden />
        </button>
        <h2 className="text-lg font-semibold">{namaPelanggan(percakapan)}</h2>
        <LabelKanal kanal={pelanggan.kanal} />
        {pelanggan.perlu_dibalas && (
          <span className="rounded-full bg-beri px-2.5 py-1 text-xs font-semibold text-white">Perlu dibalas</span>
        )}
        {percakapan.mode_percakapan === "menunggu_penjual" && !pelanggan.perlu_dibalas && (
          <span className="rounded-full bg-beri/15 px-2.5 py-1 text-xs font-semibold text-beri">Menunggu penjual</span>
        )}
        {percakapan.mode_percakapan === "manual" && percakapan.manual_sampai && (
          <span className="rounded-full bg-lembut px-2.5 py-1 text-xs font-semibold text-tinta">
            Mode manual s.d.{" "}
            {new Date(percakapan.manual_sampai).toLocaleTimeString("id-ID", {
              hour: "2-digit",
              minute: "2-digit",
              timeZone: "Asia/Jakarta",
            })}{" "}
            WIB
          </span>
        )}
      </header>

      <div ref={daftar} className="flex-1 space-y-3 overflow-y-auto bg-lembut/60 p-4">
        {pesan.map((p) => (
          <Gelembung key={p.id} milikSaya={p.arah === "keluar"} waktu={waktuRingkas(p.dibuat_pada)}>
            <FotoPesan url={p.foto_url} />
            <TeksBertautan>{p.isi}</TeksBertautan>
            {p.status_kirim === "gagal" && <strong className="mt-1 block">Tidak terkirim</strong>}
          </Gelembung>
        ))}
      </div>

      <div className="space-y-2.5 border-t border-garis bg-putih p-3">
        <div className="flex flex-wrap gap-1.5">
          {BALASAN_CEPAT.map((teks) => (
            <button
              key={teks}
              type="button"
              disabled={sibuk}
              onClick={() => kirimBalasan(teks)}
              className="min-h-9 rounded-full border border-garis-tegas bg-putih px-3.5 text-sm text-tinta hover:border-beri hover:text-beri disabled:opacity-50"
            >
              {teks}
            </button>
          ))}
        </div>
        <PesanGalat>{galat}</PesanGalat>
        <KolomTulis label="Tulis balasan" sibuk={sibuk} onKirim={kirimBalasan} />
      </div>
    </section>
  );
}

export default function HalamanChatPenjual({ searchParams }: PageProps<"/dashboard/chat">) {
  const { pelanggan } = use(searchParams);
  const { data, error, mutate } = useSWR(ALAMAT, api<Percakapan[]>, { refreshInterval: JEDA_PERIKSA_MS });
  const { mutate: segarkan } = useSWRConfig();
  const [dipilih, setDipilih] = useState<string | null>(typeof pelanggan === "string" ? pelanggan : null);
  const [hanyaPerlu, setHanyaPerlu] = useState(false);

  const semua = data ?? [];
  const jumlahPerlu = semua.filter((p) => p.pelanggan.perlu_dibalas).length;
  const tampil = hanyaPerlu ? semua.filter((p) => p.pelanggan.perlu_dibalas) : semua;
  const terbuka = semua.find((p) => p.pelanggan.id === dipilih);

  return (
    <>
      <h1 className={`mb-5 font-serif text-4xl tracking-[-0.015em] ${terbuka ? "max-lg:hidden" : ""}`}>Chat</h1>

      {data && data.length > 0 && (
        <div
          role="group"
          aria-label="Saring chat"
          className={`mb-5 grid max-w-sm grid-cols-2 gap-1 rounded-full bg-putih p-1 ${terbuka ? "max-lg:hidden" : ""}`}
        >
          <button
            type="button"
            aria-pressed={!hanyaPerlu}
            onClick={() => setHanyaPerlu(false)}
            className={`flex min-h-11 items-center justify-center gap-1.5 rounded-full px-3 text-sm transition-colors ${
              !hanyaPerlu ? "bg-beri font-semibold text-white" : "text-tinta hover:text-beri"
            }`}
          >
            Semua
            <span
              className={`inline-grid h-5 min-w-5 place-items-center rounded-full px-1 text-xs font-bold tabular-nums ${
                !hanyaPerlu ? "bg-white/20 text-white" : "bg-lembut text-beri"
              }`}
            >
              {semua.length}
            </span>
          </button>
          <button
            type="button"
            aria-pressed={hanyaPerlu}
            onClick={() => setHanyaPerlu(true)}
            className={`flex min-h-11 items-center justify-center gap-1.5 rounded-full px-3 text-sm transition-colors ${
              hanyaPerlu ? "bg-beri font-semibold text-white" : "text-tinta hover:text-beri"
            }`}
          >
            Perlu dibalas
            {jumlahPerlu > 0 && (
              <span
                className={`inline-grid h-5 min-w-5 place-items-center rounded-full px-1 text-xs font-bold tabular-nums ${
                  hanyaPerlu ? "bg-white/20 text-white" : "bg-lembut text-beri"
                }`}
              >
                {jumlahPerlu}
              </span>
            )}
          </button>
        </div>
      )}

      {error && !data && <Gagal galat={error} onUlang={() => void mutate()} />}
      {!error && !data && <Memuat />}
      {data?.length === 0 && <Kosong>Belum ada chat</Kosong>}
      {data && data.length > 0 && tampil.length === 0 && <Kosong>Semua chat sudah dibalas</Kosong>}
      {tampil.length > 0 && (
        <div className="gap-6 lg:grid lg:grid-cols-[19rem_1fr]">
          <ul className={`divide-y divide-garis self-start overflow-hidden rounded-3xl bg-putih ${terbuka ? "max-lg:hidden" : ""}`}>
            {tampil.map((p) => (
              <li key={p.pelanggan.id}>
                <button
                  type="button"
                  aria-pressed={p.pelanggan.id === dipilih}
                  onClick={() => setDipilih(p.pelanggan.id)}
                  className="w-full space-y-1.5 px-5 py-4 text-left hover:bg-lembut aria-pressed:bg-lembut"
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{namaPelanggan(p)}</span>
                    <span className="text-sm text-redup tabular-nums">{waktuRingkas(p.pesan.at(-1)!.dibuat_pada)}</span>
                  </span>
                  <span className="block truncate text-redup">{p.pesan.at(-1)!.isi}</span>
                  <span className="flex flex-wrap gap-1.5">
                    <LabelKanal kanal={p.pelanggan.kanal} />
                    {p.pelanggan.perlu_dibalas && (
                      <span className="rounded-full bg-beri px-2.5 py-1 text-xs font-semibold text-white">Perlu dibalas</span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>

          {terbuka ? (
            <IsiPercakapan
              key={terbuka.pelanggan.id}
              percakapan={terbuka}
              onTutup={() => setDipilih(null)}
              onDibalas={() => segarkan((kunci) => typeof kunci === "string" && kunci.startsWith(ALAMAT))}
            />
          ) : (
            <div className="hidden flex-col items-center justify-center rounded-3xl bg-putih px-6 py-24 text-center text-redup lg:flex">
              <MessageCircle aria-hidden className="mb-3 size-10 text-beri/40" />
              <p className="text-lg font-medium text-tinta">Pilih chat di sebelah kiri</p>
              <p className="mt-1 text-sm">Percakapan dengan pembeli akan muncul di sini.</p>
            </div>
          )}
        </div>
      )}
    </>
  );
}
