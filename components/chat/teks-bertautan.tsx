const TAUTAN = /(https?:\/\/[^\s]+)/g;

export function TeksBertautan({ children }: { children: string }) {
  return children.split(TAUTAN).map((bagian, i) =>
    i % 2 === 1 ? (
      <a key={i} href={bagian} className="font-semibold underline underline-offset-4">
        {bagian.includes("/nota/") ? "Lihat nota" : bagian}
      </a>
    ) : (
      bagian
    ),
  );
}
