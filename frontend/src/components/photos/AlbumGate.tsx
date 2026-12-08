"use client";

import { useCallback } from "react";
import type { ReactNode } from "react";
import { Lock } from "lucide-react";
import { FaceRegistration } from "@/components/trips/FaceRegistration";
import { ErrorNotice, Skeleton } from "@/components/ui/Card";
import { useAsync } from "@/hooks/useAsync";
import { membershipService } from "@/services/membership";

/**
 * Nobody sees photos before scanning their own face, the organizer included. The server enforces this
 * (the album endpoints answer 403 until a scan exists); this gate is the matching screen: scan here, then the album opens.
 */
export function AlbumGate({ tripId, children }: { tripId: string; children: ReactNode }) {
  const load = useCallback(() => membershipService.faceStatus(tripId), [tripId]);
  const { data: status, error, reload } = useAsync(load);

  if (error) return <ErrorNotice message={error.message} onRetry={reload} />;
  if (!status) return <Skeleton className="h-40" />;
  if (status.consent_current && status.selfie_count > 0) return <>{children}</>;

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-2xl border border-brand-200 bg-brand-50 p-5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-brand-600">
          <Lock className="h-5 w-5" aria-hidden />
        </span>
        <div>
          <h1 className="font-display text-xl font-semibold text-stone-900">The album is locked</h1>
          <p className="text-sm text-stone-700">No photos are shown until you scan your own face. Scan below and the album opens right away.</p>
        </div>
      </div>
      <FaceRegistration tripId={tripId} onChanged={reload} />
    </div>
  );
}
