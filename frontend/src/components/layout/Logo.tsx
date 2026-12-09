import Link from "next/link";

/** Two overlapping photo frames: the mark for "every memory, one place". */
export function LogoMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden>
      <rect x="2" y="9" width="20" height="20" rx="5" transform="rotate(-8 12 19)" fill="#fbcaa9" />
      <rect x="12" y="5" width="21" height="21" rx="5" transform="rotate(7 22 15)" fill="#d4552b" />
      <circle cx="21.5" cy="13.5" r="3.2" fill="#fff3ee" />
      <path d="M15 24c1.2-3.6 3.6-5 6.5-5s5.3 1.4 6.5 5" fill="#fff3ee" />
    </svg>
  );
}

/** `href={null}` shows the logo without a link (for guests, who have nowhere else to go). */
export function Logo({ href = "/" }: { href?: string | null }) {
  const content = (
    <>
      <LogoMark />
      <span className="font-display text-xl font-semibold tracking-tight">OurFrames</span>
    </>
  );
  return href === null ? (
    <div className="flex items-center gap-2 text-stone-900">{content}</div>
  ) : (
    <Link href={href} className="flex items-center gap-2 text-stone-900">
      {content}
    </Link>
  );
}
