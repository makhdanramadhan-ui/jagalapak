import Image from "next/image";

export function FotoPesan({ url }: { url: string | null }) {
  if (!url) return null;
  return (
    <a href={url} target="_blank" rel="noreferrer" className="mb-2 block">
      <Image src={url} alt="QRIS untuk membayar" width={260} height={260} unoptimized className="h-auto w-64 rounded-xl" />
    </a>
  );
}
