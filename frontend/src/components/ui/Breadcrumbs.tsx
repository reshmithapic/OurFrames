import Link from "next/link";

export interface Crumb {
  label: string;
  href?: string;
}

/** Raised pill: links in muted ink, the current (last) page bold. */
export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="raised-sm rounded-xl px-4 py-2.5 text-sm font-semibold text-ink-muted">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {items.map((item, index) => {
          const current = index === items.length - 1;
          return (
            <li key={`${item.label}-${index}`} className="flex items-center gap-2">
              {index > 0 && <span aria-hidden>/</span>}
              {item.href ? (
                <Link href={item.href} aria-current={current ? "page" : undefined} className={`rounded-lg px-1 transition-colors hover:text-accent ${current ? "font-extrabold text-ink" : ""}`}>
                  {item.label}
                </Link>
              ) : (
                <span aria-current={current ? "page" : undefined} className={current ? "font-extrabold text-ink" : ""}>{item.label}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
