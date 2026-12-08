"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, CalendarDays, Images, Lock, Pencil, Trash2, Users } from "lucide-react";
import { RoleBadge } from "@/components/trips/TripCard";
import { FaceRegistration } from "@/components/trips/FaceRegistration";
import { MyPhotos } from "@/components/photos/MyPhotos";
import { InvitePanel } from "@/components/trips/InvitePanel";
import { TripForm } from "@/components/trips/TripForm";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Card, EmptyState, ErrorNotice, Skeleton } from "@/components/ui/Card";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { useAsync } from "@/hooks/useAsync";
import { ApiError } from "@/lib/api";
import { coverFor } from "@/lib/cover";
import { formatDate, formatDateRange } from "@/lib/format";
import { membershipService } from "@/services/membership";
import { tripService } from "@/services/trips";
import type { TripInput } from "@/types/api";

const CONSENT_LABEL = { none: "Not yet", granted: "Consented", withdrawn: "Withdrawn" } as const;

export default function TripDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const load = useCallback(() => tripService.get(id), [id]);
  const { data: trip, error, loading, reload } = useAsync(load);
  const loadFace = useCallback(() => membershipService.faceStatus(id), [id]);
  const { data: face, reload: reloadFace } = useAsync(loadFace);
  const scanned = !!face && face.consent_current && face.selfie_count > 0;

  const [editing, setEditing] = useState(false);
  const [photosKey, setPhotosKey] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function save(input: TripInput) {
    await tripService.update(id, input);
    setEditing(false);
    toast.success("Trip updated.");
    reload();
  }

  async function remove() {
    setDeleting(true);
    try {
      await tripService.remove(id);
      toast.success("Trip deleted.");
      router.replace("/dashboard");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't delete the trip.");
      setDeleting(false);
      setConfirmDelete(false);
    }
  }

  const back = (
    <Link href="/dashboard" className="inline-flex items-center gap-1 text-sm text-stone-600 hover:text-stone-900">
      <ArrowLeft className="h-4 w-4" aria-hidden /> Back to dashboard
    </Link>
  );

  if (error) {
    const notFound = error instanceof ApiError && error.status === 404;
    return (
      <div className="space-y-4">
        {back}
        {notFound ? (
          <EmptyState icon={<Images className="h-6 w-6" aria-hidden />} title="Trip not found">
            It may have been deleted, or you may not be a member of it.
          </EmptyState>
        ) : (
          <ErrorNotice message={error.message} onRetry={reload} />
        )}
      </div>
    );
  }

  if (loading && !trip) {
    return (
      <div className="space-y-4">
        {back}
        <Skeleton className="h-10 w-1/2" />
        <Skeleton className="h-24" />
        <Skeleton className="h-40" />
      </div>
    );
  }
  if (!trip) return null;

  const isOrganizer = trip.my_role === "organizer";
  const dates = formatDateRange(trip.start_date, trip.end_date);

  return (
    <div className="space-y-6">
      {back}

      <div className={`overflow-hidden rounded-3xl bg-gradient-to-br shadow-soft ${coverFor(trip.id)}`}>
       <div className="flex flex-wrap items-end justify-between gap-4 bg-gradient-to-t from-black/25 to-transparent p-6 pt-24 sm:p-8 sm:pt-28">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-3xl font-semibold text-white drop-shadow-sm sm:text-4xl">{trip.title}</h1>
            <RoleBadge role={trip.my_role} />
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/90">
            {dates && (
              <span className="flex items-center gap-1">
                <CalendarDays className="h-4 w-4" aria-hidden /> {dates}
              </span>
            )}
            <span className="flex items-center gap-1">
              <Users className="h-4 w-4" aria-hidden /> {trip.member_count} {trip.member_count === 1 ? "person" : "people"}
            </span>
          </div>
          {trip.description && <p className="max-w-2xl whitespace-pre-line text-sm text-white/95">{trip.description}</p>}
        </div>
        {isOrganizer && (
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setEditing(true)}>
              <Pencil className="h-4 w-4" aria-hidden /> Edit
            </Button>
            <Button variant="secondary" onClick={() => setConfirmDelete(true)} className="!text-red-700">
              <Trash2 className="h-4 w-4" aria-hidden /> Delete
            </Button>
          </div>
        )}
       </div>
      </div>

      {isOrganizer ? (
        <Card className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-stone-900">Album</h2>
            <p className="text-sm text-stone-600">
              {!scanned
                ? "The album is locked. No photos are shown until you scan your own face."
                : trip.photo_count === 0
                  ? "No photos uploaded yet."
                  : `${trip.photo_count} ${trip.photo_count === 1 ? "photo" : "photos"} in the album. Below, "Your photos" holds only the ones that match your face.`}
            </p>
          </div>
          {scanned ? (
            <Link
              href={`/trips/${trip.id}/photos`}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-700"
            >
              <Images className="h-4 w-4" aria-hidden /> {trip.photo_count === 0 ? "Upload photos" : "Open the album"}
            </Link>
          ) : (
            <a href="#scan" className="inline-flex items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-5 py-2.5 text-sm font-semibold text-brand-700 hover:bg-brand-100">
              <Lock className="h-4 w-4" aria-hidden /> Scan your face to unlock
            </a>
          )}
        </Card>
      ) : null}

      <div id="scan"><FaceRegistration tripId={trip.id} onChanged={() => { reload(); reloadFace(); setPhotosKey((k) => k + 1); }} /></div>

      <MyPhotos tripId={trip.id} refreshKey={photosKey} />

      {isOrganizer && <InvitePanel tripId={trip.id} />}

      {isOrganizer && trip.members && (
        <Card>
          <h2 className="mb-3 font-display text-xl font-semibold text-stone-900">Members</h2>
          <ul className="divide-y divide-stone-100">
            {trip.members.map((member) => (
              <li key={member.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className="flex items-center gap-3 font-medium text-stone-900">
                  <Avatar name={member.name} />
                  {member.name}
                  <RoleBadge role={member.role} />
                </span>
                <span className="text-stone-500">
                  Face consent: {CONSENT_LABEL[member.consent_status]}{member.has_selfie ? " · selfie registered" : ""} · joined {formatDate(member.joined_at.slice(0, 10))}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Modal open={editing} title="Edit trip" onClose={() => setEditing(false)}>
        <TripForm
          initial={{ title: trip.title, description: trip.description, start_date: trip.start_date, end_date: trip.end_date }}
          submitLabel="Save changes"
          onSubmit={save}
          onCancel={() => setEditing(false)}
        />
      </Modal>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this trip?"
        message={`“${trip.title}”, all its photos and its member list will be permanently deleted. This can't be undone.`}
        confirmLabel="Delete trip"
        loading={deleting}
        onConfirm={remove}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}
