"use client";

import { useCallback, useState } from "react";
import { ScanFace } from "lucide-react";
import { FaceScanner } from "@/components/trips/FaceScanner";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, ErrorNotice, Skeleton } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";
import { useAsync } from "@/hooks/useAsync";
import { ApiError } from "@/lib/api";
import { membershipService } from "@/services/membership";

/** Every member (not the organizer, who never scans) scans their face with the camera. Consent is recorded silently when the scan starts. */
export function FaceRegistration({ tripId, onChanged }: { tripId: string; onChanged?: () => void }) {
  const toast = useToast();
  const load = useCallback(() => membershipService.faceStatus(tripId), [tripId]);
  const { data: status, error, reload } = useAsync(load);
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  async function startScan() {
    if (!status) return;
    setScanError(null);
    if (!status.consent_current) {
      setBusy(true);
      try {
        await membershipService.giveConsent(tripId, status.notice.version);
        reload();
      } catch (err) {
        toast.error(err instanceof ApiError ? err.message : "Couldn't start the scan. Please try again.");
        return;
      } finally {
        setBusy(false);
      }
    }
    setScanning(true);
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

  const scanned = status.consent_current && status.selfie_count > 0;
  const room = Math.max(1, Math.min(3, status.max_selfies));

  return (
    <Card className="space-y-5">
      <div className="flex items-start gap-3">
        <span className="raised-sm flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-accent">
          <ScanFace className="h-5 w-5" strokeWidth={2} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-extrabold tracking-tight text-ink">{scanned ? "Face scan complete" : "Scan your face to find your photos"}</h2>
          <p className="text-sm font-medium text-ink-muted">
            {scanned ? "Only photos matched to your face are shown to you." : "Scan your face to see the photos you appear in."}
          </p>
        </div>
        {!scanning && (
          <div className="shrink-0 self-center">
            <Button onClick={startScan} loading={busy}>
              <ScanFace className="h-4 w-4" strokeWidth={2} aria-hidden /> {scanned ? "Scan again" : "Scan my face"}
            </Button>
          </div>
        )}
      </div>

      {scanning ? (
        <div className="space-y-3">
          <FaceScanner onScan={onScan} busy={busy} maxFrames={room} />
          {scanError && (
            <Alert tone="danger" role="alert">{scanError}</Alert>
          )}
          <div className="flex justify-center">
            <Button variant="ghost" onClick={() => setScanning(false)} disabled={busy}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
