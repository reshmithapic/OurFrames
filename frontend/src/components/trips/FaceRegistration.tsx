"use client";

import { useCallback, useState } from "react";
import { ScanFace, ShieldCheck } from "lucide-react";
import { FaceScanner } from "@/components/trips/FaceScanner";
import { Button } from "@/components/ui/Button";
import { Card, ErrorNotice, Skeleton } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { useAsync } from "@/hooks/useAsync";
import { ApiError } from "@/lib/api";
import { membershipService } from "@/services/membership";

/** Every member (the organizer too): read the notice, consent, then scan your face with the camera. */
export function FaceRegistration({ tripId, onChanged }: { tripId: string; onChanged?: () => void }) {
  const toast = useToast();
  const load = useCallback(() => membershipService.faceStatus(tripId), [tripId]);
  const { data: status, error, reload } = useAsync(load);
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);

  async function run(action: () => Promise<unknown>, failure: string) {
    setBusy(true);
    try {
      await action();
      reload();
      onChanged?.();
      return true;
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : failure);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function onScan(frames: Blob[]) {
    if (!status) return;
    setScanError(null);
    setBusy(true);
    try {
      if (frames.length === 0) throw new ApiError(0, "The camera didn't deliver any picture. Please try again.");
      // A rescan replaces the old scan, but only once the camera has really produced new frames.
      if (status.selfie_count + frames.length > status.max_selfies) await membershipService.deleteSelfies(tripId);
      let ok = 0;
      let firstError = "";
      for (const frame of frames) {
        try {
          await membershipService.uploadSelfie(tripId, frame);
          ok += 1;
        } catch (err) {
          if (!firstError) firstError = err instanceof ApiError ? err.message : "Couldn't analyse the picture.";
        }
      }
      if (ok === 0) throw new ApiError(0, firstError || "No face was found. Please try again.");
      toast.success("Face scan complete. Finding your photos…");
      setScanning(false);
      reload();
      onChanged?.();
    } catch (err) {
      setScanError(err instanceof ApiError ? err.message : "The scan failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (error) return <ErrorNotice message={error.message} onRetry={reload} />;
  if (!status) return <Skeleton className="h-32" />;

  const consented = status.consent_current;
  const scanned = consented && status.selfie_count > 0;
  const room = Math.max(1, Math.min(3, status.max_selfies));

  return (
    <Card className="space-y-4">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
          <ScanFace className="h-5 w-5" aria-hidden />
        </span>
        <div>
          <h2 className="font-display text-xl font-semibold text-stone-900">{scanned ? "Face scan complete" : "Scan your face to find your photos"}</h2>
          <p className="text-sm text-stone-600">
            {!consented
              ? "Your photos stay hidden until you scan your face. First, please read and accept how it works."
              : !scanned
                ? "Consent given. Scan your face to see the photos you appear in."
                : "Only photos matched to your face are shown to you."}
          </p>
        </div>
      </div>

      {!consented ? (
        <div className="space-y-3 rounded-2xl bg-stone-50 p-4">
          <p className="flex items-center gap-2 text-sm font-medium text-stone-900">
            <ShieldCheck className="h-4 w-4" aria-hidden /> {status.notice.purpose}
          </p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-stone-700">
            {status.notice.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <Button loading={busy} onClick={() => run(() => membershipService.giveConsent(tripId, status.notice.version), "Couldn't save your consent.")}>
            I agree, continue
          </Button>
        </div>
      ) : scanning ? (
        <div className="space-y-3">
          <FaceScanner onScan={onScan} busy={busy} maxFrames={room} />
          {scanError && (
            <p role="alert" className="text-center text-sm text-red-700">
              {scanError}
            </p>
          )}
          <div className="flex justify-center">
            <Button variant="ghost" onClick={() => setScanning(false)} disabled={busy}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => {
              setScanError(null);
              setScanning(true);
            }}
          >
            <ScanFace className="h-4 w-4" aria-hidden /> {scanned ? "Scan again" : "Scan my face"}
          </Button>
          {scanned && (
            <Button variant="secondary" loading={busy} onClick={() => run(() => membershipService.deleteSelfies(tripId), "Couldn't remove your scan.")}>
              Remove my scan
            </Button>
          )}
          <Button variant="ghost" className="!text-red-700" onClick={() => setConfirmWithdraw(true)}>
            Withdraw consent
          </Button>
        </div>
      )}

      {status.consent_status === "withdrawn" && !consented && (
        <p className="text-xs text-stone-500">You withdrew consent earlier; your face data was deleted. You can opt in again above.</p>
      )}

      <ConfirmDialog
        open={confirmWithdraw}
        title="Withdraw consent?"
        message="Your face data and photo matches will be deleted right away, and your photos will be hidden again. You can opt in later."
        confirmLabel="Withdraw and delete"
        loading={busy}
        onConfirm={async () => {
          if (await run(() => membershipService.withdrawConsent(tripId), "Couldn't withdraw your consent.")) setConfirmWithdraw(false);
        }}
        onCancel={() => setConfirmWithdraw(false)}
      />
    </Card>
  );
}
