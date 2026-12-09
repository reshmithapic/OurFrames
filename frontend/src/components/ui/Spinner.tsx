import { Loader2 } from "lucide-react";

export function Spinner({ className = "h-5 w-5", label = "Loading…" }: { className?: string; label?: string }) {
  return (
    <span role="status" className="inline-flex text-accent">
      <Loader2 className={`animate-spin ${className}`} strokeWidth={2} aria-hidden />
      <span className="sr-only">{label}</span>
    </span>
  );
}
