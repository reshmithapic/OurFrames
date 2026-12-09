import { Download } from "lucide-react";
import { buttonClasses } from "@/components/ui/Button";

/**
 * A plain link: the browser downloads the ZIP itself, streaming it to disk, with the session cookie attached.
 * (A fetch + blob would hold the whole archive in memory.) Disabled when there is nothing to download.
 */
export function DownloadLink({ href, disabled, children }: { href: string; disabled?: boolean; children: React.ReactNode }) {
  const cls = buttonClasses({ variant: "secondary" });
  if (disabled) {
    return (
      <span aria-disabled="true" className={cls}>
        <Download className="h-4 w-4" strokeWidth={2} aria-hidden /> {children}
      </span>
    );
  }
  return (
    <a href={href} download className={cls}>
      <Download className="h-4 w-4" strokeWidth={2} aria-hidden /> {children}
    </a>
  );
}
