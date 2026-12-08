import { Download } from "lucide-react";

/**
 * A plain link: the browser downloads the ZIP itself, streaming it to disk, with the session cookie attached.
 * (A fetch + blob would hold the whole archive in memory.) Disabled when there is nothing to download.
 */
export function DownloadLink({ href, disabled, children }: { href: string; disabled?: boolean; children: React.ReactNode }) {
  const base = "inline-flex items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white/80 px-4 py-2.5 text-sm font-medium text-stone-900";
  if (disabled) {
    return (
      <span aria-disabled="true" className={`${base} cursor-not-allowed opacity-50`}>
        <Download className="h-4 w-4" aria-hidden /> {children}
      </span>
    );
  }
  return (
    <a href={href} download className={`${base} hover:bg-stone-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-500`}>
      <Download className="h-4 w-4" aria-hidden /> {children}
    </a>
  );
}
