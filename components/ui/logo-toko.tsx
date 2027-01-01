import Image from "next/image";

export function LogoToko({ url, className }: { url: string; className: string }) {
  return <Image src={url} alt="" width={160} height={160} className={`rounded-full object-cover ${className}`} />;
}
