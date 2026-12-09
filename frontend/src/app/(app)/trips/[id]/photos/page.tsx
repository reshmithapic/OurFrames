"use client";

import { Suspense, useCallback } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, Images } from "lucide-react";
import { FolderBrowser } from "@/components/photos/FolderBrowser";
import { EmptyState, ErrorNotice, Skeleton } from "@/components/ui/Card";
import { useAsync } from "@/hooks/useAsync";
import { ApiError } from "@/lib/api";
import { tripService } from "@/services/trips";

function TripFolders() {
  const { id } = useParams<{ id: string }>();
  const folderId = useSearchParams().get("f");
  const loadTrip = useCallback(() => tripService.get(id), [id]);
  const { data: trip, error, loading, reload } = useAsync(loadTrip);

  const back = (
    <Link href={`/trips/${id}`} className="inline-flex items-center gap-1 text-sm text-stone-600 hover:text-stone-900">
      <ArrowLeft className="h-4 w-4" aria-hidden /> Back to event
    </Link>
  );

  let body;
  if (error) {
    body = <ErrorNotice message={error instanceof ApiError && error.status === 404 ? "Event not found." : error.message} />;
  } else if (loading && !trip) {
    body = (
      <>
        <Skeleton className="h-8 w-1/3" />
        <Skeleton className="h-40" />
      </>
    );
  } else if (!trip) {
    body = null;
  } else if (trip.my_role !== "organizer") {
    body = (
      <EmptyState icon={<Images className="h-6 w-6" aria-hidden />} title="Only the organizer manages the folders">
        Your own photos, from every folder, appear on the event page after you scan your face.
      </EmptyState>
    );
  } else {
    body = <FolderBrowser trip={trip} folderId={folderId} onTripChanged={reload} />;
  }

  return (
    <div className="space-y-4">
      {back}
      {body}
    </div>
  );
}

export default function TripPhotosPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64" />}>
      <TripFolders />
    </Suspense>
  );
}
