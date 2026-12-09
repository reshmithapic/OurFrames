"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, Globe } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useAsync } from "@/hooks/useAsync";
import { useToast } from "@/components/ui/Toast";
import { authService } from "@/services/auth";

/**
 * The organizer's sign-in page as a public Cloudflare link plus QR, so they can sign in from any phone or laptop.
 * Only shown while the tunnel is running; `showOffline` adds a hint for when it isn't.
 */
export function PublicLoginLink({ showOffline = false }: { showOffline?: boolean }) {
  const toast = useToast();
  const { data } = useAsync(authService.publicUrl);
  const link = data?.url ? `${data.url}/login` : null;
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!link) return;
    let cancelled = false;
    QRCode.toDataURL(link, { width: 220, margin: 1, errorCorrectionLevel: "M" }).then((url) => {
      if (!cancelled) setQr(url);
    });
    return () => {
      cancelled = true;
    };
  }, [link]);

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      toast.error("Couldn't copy automatically. Select the link and copy it by hand.");
    }
  }

  if (!data) return null;
  if (!link) {
    return showOffline ? (
      <p className="flex items-center gap-2 text-xs font-semibold text-ink-muted">
        <Globe className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden /> No public sign-in link: start the Cloudflare tunnel to get one.
      </p>
    ) : null;
  }

  return (
    <div className="inset flex flex-wrap items-center gap-4 rounded-panel p-4">
      {qr && (
        <span className="raised-sm shrink-0 rounded-xl bg-shadow-light p-1.5">
          {/* eslint-disable-next-line @next/next/no-img-element -- generated data URL */}
          <img src={qr} alt="QR code for the public sign-in link" className="h-24 w-24 rounded-lg" />
        </span>
      )}
      <div className="min-w-0 flex-1 space-y-2">
        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-ink-muted">
          <Globe className="h-3.5 w-3.5" strokeWidth={2} aria-hidden /> Sign in from any device
        </p>
        <p className="break-all text-sm font-semibold text-ink">{link}</p>
        <Button variant="secondary" size="sm" onClick={copy}>
          {copied ? <Check className="h-4 w-4" strokeWidth={2} aria-hidden /> : <Copy className="h-4 w-4" strokeWidth={2} aria-hidden />}
          {copied ? "Copied" : "Copy link"}
        </Button>
      </div>
    </div>
  );
}
