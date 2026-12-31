import type { Metadata } from "next";
import { Merek } from "@/components/ui/merek";
import { Tenda } from "@/components/ui/tenda";

export const metadata: Metadata = { title: "Kebijakan privasi" };

const BAGIAN = [
  {
    judul: "Data yang kami simpan",
    isi: [
      "Penjual: alamat email, data toko, kue, foto, jadwal, QRIS atau rekening, obrolan dengan asisten AI, dan alamat notifikasi perangkat kalau dinyalakan.",
      "Pembeli: isi chat, pesanan, alamat kalau minta diantar, foto bukti pembayaran, dan penanda sesi di browser. Untuk chat dari WhatsApp atau Instagram, nomor atau ID akun dan nama profil ikut tersimpan.",
      "Kalau Anda masuk dengan Google, kami menerima nama, alamat email, dan foto profil dari Google. Kami tidak meminta akses ke Gmail, Drive, atau layanan Google lainnya.",
    ],
  },
  {
    judul: "Untuk apa data dipakai",
    isi: [
      "Data dipakai untuk masuk ke akun, menampilkan toko, melayani chat, dan memproses pesanan. Data tidak dijual dan tidak dipakai untuk iklan.",
      "Foto bukti pembayaran dibaca Google Gemini untuk dicocokkan dengan pesanan. Tutup dulu saldo atau data lain yang tidak perlu sebelum mengirimnya.",
      "Isi chat, data toko, dan pesanan diproses oleh layanan AI Google Gemini atau Groq supaya asisten bisa menjawab. Penyedia itu dapat memakai isi chat untuk mengembangkan layanannya, jadi jangan menulis kata sandi, nomor kartu, atau data rahasia di chat.",
    ],
  },
  {
    judul: "Siapa yang bisa melihat",
    isi: [
      "Penjual hanya bisa melihat data tokonya sendiri. Foto bukti pembayaran hanya bisa dibuka penjual toko itu. Nota bisa dibuka siapa pun yang memegang tautannya. Data disimpan di Supabase dan aplikasi berjalan di Vercel.",
    ],
  },
];

export default function HalamanPrivasi() {
  return (
    <div className="min-h-dvh bg-lembut pb-16">
      <Tenda />
      <main className="mx-auto max-w-2xl px-5 pt-6">
        <Merek />
        <h1 className="mt-6 font-serif text-4xl leading-tight tracking-[-0.015em] text-beri sm:text-5xl">
          Kebijakan privasi
        </h1>
        <p className="mt-4 text-redup">Berlaku sejak 31 Desember 2026</p>
        <div className="mt-8 space-y-4">
          {BAGIAN.map(({ judul, isi }) => (
            <section key={judul} className="space-y-3 rounded-3xl bg-putih p-6">
              <h2 className="font-serif text-2xl">{judul}</h2>
              {isi.map((paragraf) => (
                <p key={paragraf}>{paragraf}</p>
              ))}
            </section>
          ))}
          <section className="space-y-3 rounded-3xl bg-putih p-6">
            <h2 className="font-serif text-2xl">Menghapus data</h2>
            <p>
              Kuelola dibuat oleh tim mahasiswa untuk Tech League 2026. Untuk meminta data Anda dihapus, tulis
              permintaan di{" "}
              <a
                href="https://github.com/makhdanramadhan-ui/kuelola/issues"
                className="font-semibold text-beri underline underline-offset-4"
              >
                halaman GitHub Kuelola
              </a>{" "}
              tanpa mencantumkan data pribadi, lalu tim akan menghubungi Anda.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
