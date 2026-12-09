/** Inset track with an accent fill that animates its width. `value` is 0..100. */
export function Progress({ value, label, className = "" }: { value: number; label: string; className?: string }) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className={`inset h-3 rounded-full p-[3px] ${className}`} role="progressbar" aria-valuenow={clamped} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className="h-full rounded-full bg-accent transition-[width] duration-300 ease-out" style={{ width: `${clamped}%` }} />
    </div>
  );
}
