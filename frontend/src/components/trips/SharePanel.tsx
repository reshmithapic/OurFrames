"use client";

import { useCallback, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, Download, Globe, Link2, Share2 } from "lucide-react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Field";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import { ApiError } from "@/lib/api";
import { authService } from "@/services/auth";
import { membershipService } from "@/services/membership";

/**
 * Organizer only. Creates an invite link and shows it as a link plus a QR code for the people who are not in yet.
 * The address is the Cloudflare tunnel's public https URL when one is running, otherwise this browser's address
 * (which only works on the same network). Only a hash of the token is stored, so a link is shown right after creation.
 */
const EXPIRY_CHOICES = [7, 14, 30, 60] as const;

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
    <Card className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-ink-muted">Invite</p>
        <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-ink">{heading}</h2>
        <p className="mt-1 text-sm font-medium text-ink-muted">Send this link or QR code to everyone who isn&apos;t in yet. They verify their phone, scan their face and see their photos.</p>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <span className="text-sm font-bold text-ink">Link expires in</span>
        <Tabs
          label="Link expires after"
          prefix="expiry"
          tabs={EXPIRY_CHOICES.map((d) => ({ id: String(d), label: `${d} days` }))}
          value={String(days)}
          onChange={(id) => setDays(Number(id))}
        />
        <Button onClick={create} loading={creating}>
          <Link2 className="h-4 w-4" strokeWidth={2} aria-hidden /> {link ? "New link" : "Get link & QR"}
        </Button>
      </div>

      {link && (
        <div className="inset grid gap-5 rounded-panel p-5 sm:grid-cols-[auto_1fr] sm:items-center">
          {qr && (
            <div className="mx-auto flex flex-col items-center gap-3">
              <span className="raised-sm rounded-2xl bg-shadow-light p-2">
                {/* eslint-disable-next-line @next/next/no-img-element -- generated data URL */}
                <img src={qr} alt="QR code for the invite link" className="h-44 w-44 rounded-xl" />
              </span>
              <a href={qr} download="ourframes-invite-qr.png" className={buttonClasses({ variant: "secondary" })}>
                <Download className="h-4 w-4" strokeWidth={2} aria-hidden /> Download QR
              </a>
            </div>
          )}
          <div className="space-y-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-muted">
              <Globe className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
              {isPublic ? "Public Cloudflare link: works from any phone." : "Local link: only works on this network. Start the Cloudflare tunnel for a public link."}
            </p>
            <div className="flex items-end gap-3">
              <div className="min-w-0 flex-1">
                <Input label="Invite link" readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
              </div>
              <Button variant="secondary" onClick={copy}>
                {copied ? <Check className="h-4 w-4" strokeWidth={2} aria-hidden /> : <Copy className="h-4 w-4" strokeWidth={2} aria-hidden />}
                {copied ? "Copied" : "Copy"}
              </Button>
              {canShare && (
                <Button variant="secondary" onClick={nativeShare} aria-label="Share">
                  <Share2 className="h-4 w-4" strokeWidth={2} aria-hidden />
                </Button>
              )}
            </div>
            <p className="text-xs font-medium text-ink-muted">Copy it now. For safety the link can&apos;t be shown again.</p>
          </div>
        </div>
      )}
    </Card>
  );
}
