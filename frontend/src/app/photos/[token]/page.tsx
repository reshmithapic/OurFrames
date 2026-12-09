"use client";

import { useCallback, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { MapPin } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { JoinSteps } from "@/components/trips/JoinSteps";
import { Card, ErrorNotice } from "@/components/ui/Card";
import { Spinner } from "@/components/ui/Spinner";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/hooks/useAuth";
import { ApiError } from "@/lib/api";
import { membershipService } from "@/services/membership";

/** Landing page of an invitation link. Public: the preview shows only the trip title and organizer. */
export default function JoinPage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const { loading: authLoading } = useAuth();
  const load = useCallback(() => membershipService.preview(token), [token]);
  const { data: preview, error, loading } = useAsync(load);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  async function join() {
    setJoining(true);
    setJoinError(null);
    try {
      const result = await membershipService.accept(token);
      router.replace(`/trips/${result.trip_id}`);
    } catch (err) {
      setJoinError(err instanceof ApiError ? err.message : "Couldn't join the trip. Please try again.");
      setJoining(false);
    }
  }

  const invalid = error instanceof ApiError && error.status === 404;

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 px-6 py-12">
      <Logo />
      <Card className="w-full max-w-sm text-center">
        {loading || authLoading ? (
          <div className="flex justify-center py-6">
            <Spinner className="h-6 w-6" />
          </div>
        ) : invalid ? (
          <>
            <h1 className="text-2xl font-extrabold tracking-tight text-ink">Link not valid</h1>
            <p className="mt-2 text-sm font-medium text-ink-muted">This invitation link is invalid or has expired. Ask the organizer for a new one.</p>
          </>
        ) : error ? (
          <ErrorNotice message={error.message} />
        ) : preview ? (
          <div className="space-y-5">
            <span className="raised-sm mx-auto flex h-14 w-14 items-center justify-center rounded-full text-accent">
              <MapPin className="h-6 w-6" strokeWidth={2} aria-hidden />
            </span>
            <div>
              <p className="text-sm font-medium text-ink-muted">{preview.organizer_name} invited you to</p>
              <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-ink">{preview.trip_title}</h1>
            </div>
            <JoinSteps
              alreadyMember={preview.already_member}
              onJoin={join}
              joining={joining}
              joinError={joinError}
            />
          </div>
        ) : null}
      </Card>
    </div>
  );
}
