import { TautanTombol } from "@/components/ui/tombol";

export default function TidakDitemukan() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 px-6 text-center">
      <h1 className="font-serif text-4xl font-medium tracking-[-0.02em]">Halaman ini tidak ada</h1>
      <TautanTombol href="/">Ke halaman depan</TautanTombol>
    </main>
  );
}
