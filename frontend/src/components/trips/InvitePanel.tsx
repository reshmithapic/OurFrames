"use client";

import { useCallback, useState } from "react";
import { Check, Copy, Link2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, ErrorNotice } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";
import { useAsync } from "@/hooks/useAsync";
import { ApiError } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { membershipService } from "@/services/membership";

/** Organizer only. A link is shown once, right after creation: only its hash is stored on the server. */
export function InvitePanel({ tripId }: { tripId: string }) {
  const toast = useToast();
  const load = useCallback(() => membershipService.listInvitations(tripId), [tripId]);
  const { data: invitations, error, reload } = useAsync(load);
  const [creating, setCreating] = useState(false);
  const [freshLink, setFreshLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function create() {
    setCreating(true);
    try {
      const inv = await membershipService.createInvitation(tripId);
      setFreshLink(`${window.location.origin}${inv.join_path}`);
      setCopied(false);
      reload();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't create the invitation.");
    } finally {
      setCreating(false);
    }
  }

  async function copy() {
    if (!freshLink) return;
    try {
      await navigator.clipboard.writeText(freshLink);
      setCopied(true);
    } catch {
      toast.error("Couldn't copy automatically. Select the link and copy it by hand.");
    }
  }

  async function revoke(id: string) {
    try {
      await membershipService.revokeInvitation(tripId, id);
      toast.success("Invitation revoked.");
      reload();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't revoke the invitation.");
    }
  }

  const active = (invitations ?? []).filter((i) => i.status === "active");

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold text-stone-900">Invite friends</h2>
          <p className="text-sm text-stone-600">Anyone with the link can join this trip after signing in. Links expire after 7 days.</p>
        </div>
        <Button onClick={create} loading={creating}>
          <Link2 className="h-4 w-4" aria-hidden /> New invite link
        </Button>
      </div>

      {freshLink && (
        <div className="space-y-2 rounded-xl border border-brand-200 bg-brand-50 p-3">
          <p className="text-xs text-stone-600">Copy it now. For safety the link can&apos;t be shown again.</p>
          <div className="flex gap-2">
            <input readOnly value={freshLink} onFocus={(e) => e.currentTarget.select()} aria-label="Invite link" className="min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm" />
            <Button variant="secondary" onClick={copy}>
              {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
        </div>
      )}

      {error && <ErrorNotice message={error.message} onRetry={reload} />}

      {active.length > 0 && (
        <ul className="divide-y divide-stone-100 text-sm">
          {active.map((inv) => (
            <li key={inv.id} className="flex items-center justify-between gap-3 py-2">
              <span className="text-stone-600">Active link · expires {formatDate(inv.expires_at.slice(0, 10))}</span>
              <button onClick={() => revoke(inv.id)} className="font-medium text-red-700 hover:underline">
                Revoke
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
