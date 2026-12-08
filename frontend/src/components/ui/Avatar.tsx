const TINTS = ["bg-brand-100 text-brand-700", "bg-sage-100 text-sage-600", "bg-amber-100 text-amber-800", "bg-rose-100 text-rose-800"];

export function Avatar({ name, size = "h-9 w-9" }: { name: string; size?: string }) {
  const initial = name.trim().charAt(0).toUpperCase() || "?";
  const tint = TINTS[(name.length + initial.charCodeAt(0)) % TINTS.length];
  return (
    <span aria-hidden className={`flex shrink-0 items-center justify-center rounded-full text-sm font-semibold ${size} ${tint}`}>
      {initial}
    </span>
  );
}
