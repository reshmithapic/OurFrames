"use client";

import { useCallback, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Loader2, MapPin } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { JoinSteps } from "@/components/trips/JoinSteps";
import { ErrorNotice } from "@/components/ui/Card";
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
    <div className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-12">
      <Logo />
      <div className="relative w-full max-w-sm">
       <div aria-hidden className="absolute inset-0 -rotate-3 rounded-3xl bg-brand-200/70" />
       <div aria-hidden className="absolute inset-0 rotate-2 rounded-3xl bg-sage-100" />
       <div className="relative rounded-3xl border border-stone-200/70 bg-white p-7 text-center shadow-lift">
        {loading || authLoading ? (
          <div role="status" className="flex justify-center py-6 text-stone-500">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
            <span className="sr-only">Loading…</span>
          </div>
        ) : invalid ? (
          <>
            <h1 className="font-display text-2xl font-semibold text-stone-900">Link not valid</h1>
            <p className="mt-2 text-sm text-stone-600">This invitation link is invalid or has expired. Ask the organizer for a new one.</p>
          </>
        ) : error ? (
          <ErrorNotice message={error.message} />
        ) : preview ? (
          <div className="space-y-4">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-100 text-brand-700">
              <MapPin className="h-6 w-6" aria-hidden />
            </span>
            <div>
              <p className="text-sm text-stone-600">{preview.organizer_name} invited you to</p>
              <h1 className="mt-1 font-display text-2xl font-semibold text-stone-900">{preview.trip_title}</h1>
            </div>
            <JoinSteps
              alreadyMember={preview.already_member}
              onJoin={join}
              joining={joining}
              joinError={joinError}
            />
          </div>
        ) : null}
       </div>
      </div>
    </div>
  );
}
