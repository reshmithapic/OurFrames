"use client";

import { useCallback, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, Globe, Link2, Share2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";
import { ApiError } from "@/lib/api";
import { authService } from "@/services/auth";
import { membershipService } from "@/services/membership";

/**
 * Organizer only. Creates an invite link and shows it as a link plus a QR code for the people who are not in yet.
 * The address is the Cloudflare tunnel's public https URL when one is running, otherwise this browser's address
 * (which only works on the same network). Only a hash of the token is stored, so a link is shown right after creation.
 */
const EXPIRY_CHOICES = [7, 14, 21, 28] as const;

export function SharePanel({ tripId, heading = "Share with everyone" }: { tripId: string; heading?: string }) {
  const toast = useToast();
  const [creating, setCreating] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [isPublic, setIsPublic] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [days, setDays] = useState<number>(7);

  const create = useCallback(async () => {
    setCreating(true);
    try {
      const [inv, pub] = await Promise.all([
        membershipService.createInvitation(tripId, days),
        authService.publicUrl().catch(() => ({ url: null })),
      ]);
      const base = pub.url ?? window.location.origin;
      const url = `${base}${inv.join_path}`;
      setLink(url);
      setIsPublic(pub.url !== null);
      setQr(await QRCode.toDataURL(url, { width: 280, margin: 1, errorCorrectionLevel: "M" }));
      setCopied(false);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't create the invitation.");
    } finally {
      setCreating(false);
    }
  }, [tripId, days, toast]);

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      toast.error("Couldn't copy automatically. Select the link and copy it by hand.");
    }
  }

  async function nativeShare() {
    if (!link) return;
    try {
      await navigator.share({ title: "Find your photos", text: "Open this link to find your photos:", url: link });
    } catch {
      // dismissed
    }
  }

  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold text-stone-900">{heading}</h2>
          <p className="text-sm text-stone-600">Send this link or QR code to everyone who isn&apos;t in yet. They verify their phone, scan their face and see their photos.</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div role="radiogroup" aria-label="Link expires after" className="flex items-center gap-2">
          <span className="text-sm font-medium text-stone-700">Link expires in</span>
          {EXPIRY_CHOICES.map((d) => (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={days === d}
              onClick={() => setDays(d)}
              className={`rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
                days === d ? "border-brand-600 bg-brand-600 text-white" : "border-stone-300 bg-white text-stone-700 hover:border-brand-400"
              }`}
            >
              {d} days
            </button>
          ))}
        </div>
        <Button onClick={create} loading={creating}>
          <Link2 className="h-4 w-4" aria-hidden /> {link ? "New link" : "Get link & QR"}
        </Button>
      </div>

      {link && (
        <div className="grid gap-4 rounded-xl border border-brand-200 bg-brand-50 p-4 sm:grid-cols-[auto_1fr] sm:items-center">
          {qr && (
            // eslint-disable-next-line @next/next/no-img-element -- generated data URL
            <img src={qr} alt="QR code for the invite link" className="mx-auto h-44 w-44 rounded-xl bg-white p-2 shadow-sm" />
          )}
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-xs text-stone-600">
              <Globe className="h-3.5 w-3.5" aria-hidden />
              {isPublic ? "Public Cloudflare link: works from any phone." : "Local link: only works on this network. Start the Cloudflare tunnel for a public link."}
            </p>
            <div className="flex gap-2">
              <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label="Invite link" className="min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm" />
              <Button variant="secondary" onClick={copy}>
                {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
                {copied ? "Copied" : "Copy"}
              </Button>
              {canShare && (
                <Button variant="secondary" onClick={nativeShare} aria-label="Share">
                  <Share2 className="h-4 w-4" aria-hidden />
                </Button>
              )}
            </div>
            <p className="text-xs text-stone-500">Copy it now. For safety the link can&apos;t be shown again.</p>
          </div>
        </div>
      )}
    </Card>
  );
}
