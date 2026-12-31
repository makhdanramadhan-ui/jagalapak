export function Tenda({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden className={`drop-shadow-[0_3px_3px_rgb(59_23_32/0.16)] ${className}`}>
      <div className="tenda" />
    </div>
  );
}
