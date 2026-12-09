import Link from "next/link";
import { Frame } from "lucide-react";

/** Raised tile with an accent frame icon: the mark for "every memory, one place". */
export function LogoMark({ className = "h-11 w-11" }: { className?: string }) {
  return (
    <span className={`raised-sm flex items-center justify-center rounded-2xl text-accent ${className}`}>
      <Frame className="h-6 w-6" strokeWidth={2} aria-hidden />
    </span>
  );
}

/** `href={null}` shows the logo without a link (for guests, who have nowhere else to go). */
export function Logo({ href = "/" }: { href?: string | null }) {
  const content = (
    <>
      <LogoMark />
      <span className="text-xl font-extrabold tracking-tight">OurFrames</span>
    </>
  );
  return href === null ? (
    <div className="flex items-center gap-3 text-ink">{content}</div>
  ) : (
    <Link href={href} className="flex items-center gap-3 rounded-2xl text-ink">
      {content}
    </Link>
  );
}
