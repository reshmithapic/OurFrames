"use client";

import { useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Images } from "lucide-react";
import { AlbumGate } from "@/components/photos/AlbumGate";
import { PhotoLibrary } from "@/components/photos/PhotoLibrary";
import { EmptyState, ErrorNotice, Skeleton } from "@/components/ui/Card";
import { useAsync } from "@/hooks/useAsync";
import { ApiError } from "@/lib/api";
import { tripService } from "@/services/trips";

export default function TripPhotosPage() {
  const { id } = useParams<{ id: string }>();
  const loadTrip = useCallback(() => tripService.get(id), [id]);
  const { data: trip, error, loading } = useAsync(loadTrip);

  const back = (
    <Link href={`/trips/${id}`} className="inline-flex items-center gap-1 text-sm text-stone-600 hover:text-stone-900">
      <ArrowLeft className="h-4 w-4" aria-hidden /> Back to trip
    </Link>
  );

  let body;
  if (error) {
    body = <ErrorNotice message={error instanceof ApiError && error.status === 404 ? "Trip not found." : error.message} />;
  } else if (loading || !trip) {
    body = (
      <>
        <Skeleton className="h-8 w-1/3" />
        <Skeleton className="h-40" />
      </>
    );
  } else if (trip.my_role !== "organizer") {
    body = (
      <EmptyState icon={<Images className="h-6 w-6" aria-hidden />} title="Only the organizer manages the album">
        Your own photos appear on the trip page after you scan your face.
      </EmptyState>
    );
  } else {
    body = (
      <AlbumGate tripId={trip.id}>
        <PhotoLibrary tripId={trip.id} tripTitle={trip.title} />
      </AlbumGate>
    );
  }

  return (
    <div className="space-y-4">
      {back}
      {body}
    </div>
  );
}
