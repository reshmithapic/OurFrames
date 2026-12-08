"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Loader2, MapPin } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { Button } from "@/components/ui/Button";
import { ErrorNotice } from "@/components/ui/Card";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/hooks/useAuth";
import { ApiError } from "@/lib/api";
import { membershipService } from "@/services/membership";

/** Landing page of an invitation link. Public: the preview shows only the trip title and organizer. */
export default function JoinPage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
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

  const next = encodeURIComponent(`/join/${token}`);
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
            {user ? (
              <>
                <p className="text-sm text-stone-600">Joined as {user.name}. You&apos;ll be asked about face recognition after joining.</p>
                {joinError && (
                  <p role="alert" className="text-sm text-red-700">
                    {joinError}
                  </p>
                )}
                <Button className="w-full" onClick={join} loading={joining}>
                  {preview.already_member ? "Open trip" : "Join trip"}
                </Button>
              </>
            ) : (
              <div className="space-y-2">
                <p className="text-sm text-stone-600">Sign in or create an account to join.</p>
                <Link href={`/register?next=${next}`} className="block rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-brand-700">
                  Create an account
                </Link>
                <Link href={`/login?next=${next}`} className="block rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-medium text-stone-900 hover:bg-stone-50">
                  Sign in
                </Link>
              </div>
            )}
          </div>
        ) : null}
       </div>
      </div>
    </div>
  );
}
