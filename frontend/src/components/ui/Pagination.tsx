import { ChevronLeft, ChevronRight } from "lucide-react";

/** Raised number buttons; the active page is filled with the accent. `page` is 1-based. */
export function Pagination({ page, pageCount, onChange }: { page: number; pageCount: number; onChange: (page: number) => void }) {
  if (pageCount <= 1) return null;
  const item = "flex h-10 min-w-10 items-center justify-center rounded-full px-3 text-sm font-bold transition-[box-shadow,color] duration-200";
  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-center gap-2">
      <button onClick={() => onChange(page - 1)} disabled={page <= 1} aria-label="Previous page" className={`${item} raised-sm text-ink hover:text-accent active:shadow-pressed disabled:text-ink-disabled disabled:shadow-pressed`}>
        <ChevronLeft className="h-4 w-4" strokeWidth={2} aria-hidden />
      </button>
      {Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => (
        <button key={n} onClick={() => onChange(n)} aria-current={n === page ? "page" : undefined} className={`${item} ${n === page ? "bg-accent text-white shadow-raised-sm" : "raised-sm text-ink hover:text-accent active:shadow-pressed"}`}>
          {n}
        </button>
      ))}
      <button onClick={() => onChange(page + 1)} disabled={page >= pageCount} aria-label="Next page" className={`${item} raised-sm text-ink hover:text-accent active:shadow-pressed disabled:text-ink-disabled disabled:shadow-pressed`}>
        <ChevronRight className="h-4 w-4" strokeWidth={2} aria-hidden />
      </button>
    </nav>
  );
}
