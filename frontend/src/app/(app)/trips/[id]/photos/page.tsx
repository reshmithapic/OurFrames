"use client";

import { Suspense, useCallback } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, Images } from "lucide-react";
import { FolderBrowser } from "@/components/photos/FolderBrowser";
import { buttonClasses } from "@/components/ui/Button";
import { EmptyState, ErrorNotice, Skeleton } from "@/components/ui/Card";
import { useAsync } from "@/hooks/useAsync";
import { ApiError } from "@/lib/api";
import { tripService } from "@/services/trips";

function TripFolders() {
  const { id } = useParams<{ id: string }>();
  const folderId = useSearchParams().get("f");
  const loadTrip = useCallback(() => tripService.get(id), [id]);
  const { data: trip, error, loading, reload } = useAsync(loadTrip);

  const backHref = `/trips/${id}`;
  const back = (
    <Link href={backHref} className={buttonClasses({ variant: "secondary", className: "self-start" })}>
      <ArrowLeft className="h-4 w-4" strokeWidth={2} aria-hidden /> Back to event
    </Link>
  );
  let showBack = true;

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
    body = <FolderBrowser trip={trip} folderId={folderId} backHref={backHref} onTripChanged={reload} />;
    showBack = false; // the browser renders its own back button next to the breadcrumb
  }

  return (
    <div className="flex flex-col gap-8">
      {showBack && back}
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
