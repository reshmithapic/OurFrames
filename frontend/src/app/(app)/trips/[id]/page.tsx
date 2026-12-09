"use client";

import { useCallback, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, CalendarDays, FolderOpen, Images, Pencil, Trash2, Users } from "lucide-react";
import { RoleBadge } from "@/components/trips/TripCard";
import { FaceRegistration } from "@/components/trips/FaceRegistration";
import { MyPhotos } from "@/components/photos/MyPhotos";
import { SharePanel } from "@/components/trips/SharePanel";
import { Banner } from "@/components/ui/Banner";
import { TripForm } from "@/components/trips/TripForm";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Card, EmptyState, ErrorNotice, Skeleton } from "@/components/ui/Card";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { useAsync } from "@/hooks/useAsync";
import { ApiError } from "@/lib/api";
import { formatDate, formatDateRange } from "@/lib/format";
import { tripService } from "@/services/trips";
import type { TripInput } from "@/types/api";

const CONSENT_LABEL = { none: "Not yet", granted: "Consented", withdrawn: "Withdrawn" } as const;
const CONSENT_TONE = { none: "neutral", granted: "accent", withdrawn: "danger" } as const;

export default function TripDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { user } = useAuth();
  const load = useCallback(() => tripService.get(id), [id]);
  const { data: trip, error, loading, reload } = useAsync(load);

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

  // People who joined through a link have no dashboard: they only see their event.
  const back = user?.is_guest ? null : (
    <Link href="/dashboard" className={buttonClasses({ variant: "secondary", className: "self-start" })}>
      <ArrowLeft className="h-4 w-4" strokeWidth={2} aria-hidden /> Back to dashboard
    </Link>
  );

  if (error) {
    const notFound = error instanceof ApiError && error.status === 404;
    return (
      <div className="flex flex-col gap-6">
        {back}
        {notFound ? (
          <EmptyState icon={<Images className="h-6 w-6" strokeWidth={2} aria-hidden />} title="Event not found">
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
      <div className="flex flex-col gap-6">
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
    <div className="flex flex-col gap-8">
      {!user?.is_guest && (
        <div className="flex flex-wrap items-center gap-4">
          {back}
          <Breadcrumbs items={[{ label: "Events", href: "/dashboard" }, { label: trip.title }]} />
        </div>
      )}

      <Banner
        id={trip.id}
        src={`/api/trips/${trip.id}/banner`}
        hasBanner={trip.has_banner}
        target={isOrganizer ? { tripId: trip.id } : undefined}
        onChanged={reload}
      >
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[32px] font-extrabold tracking-tight text-white sm:text-[40px]">{trip.title}</h1>
            <RoleBadge role={trip.my_role} />
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-semibold text-white/90">
            {dates && (
              <span className="flex items-center gap-1">
                <CalendarDays className="h-4 w-4" strokeWidth={2} aria-hidden /> {dates}
              </span>
            )}
            <span className="flex items-center gap-1">
              <Users className="h-4 w-4" strokeWidth={2} aria-hidden /> {trip.member_count} {trip.member_count === 1 ? "person" : "people"}
            </span>
          </div>
          {trip.description && <p className="max-w-2xl whitespace-pre-line text-sm font-medium text-white/95">{trip.description}</p>}
        </div>
        {isOrganizer && (
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setEditing(true)}>
              <Pencil className="h-4 w-4" strokeWidth={2} aria-hidden /> Edit
            </Button>
            <Button variant="secondary" onClick={() => setConfirmDelete(true)} className="!text-danger">
              <Trash2 className="h-4 w-4" strokeWidth={2} aria-hidden /> Delete
            </Button>
          </div>
        )}
      </Banner>

      {isOrganizer ? (
        <Card className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight text-ink">Folders &amp; photos</h2>
            <p className="mt-1 text-sm font-medium text-ink-muted">
              {trip.photo_count === 0
                ? "Create folders and sub-folders, then drag your photos in."
                : `${trip.photo_count} ${trip.photo_count === 1 ? "photo" : "photos"} in this event. Open it to manage folders and upload more.`}
            </p>
          </div>
          <Link href={`/trips/${trip.id}/photos`} className={buttonClasses({ variant: "primary" })}>
            <FolderOpen className="h-4 w-4" strokeWidth={2} aria-hidden /> {trip.photo_count === 0 ? "Create folders & upload" : "Open folders"}
          </Link>
        </Card>
      ) : null}

      {/* Face scan and "my photos" are for members only; the organizer manages photos from the folders page. */}
      {!isOrganizer && (
        <>
          <div id="scan"><FaceRegistration tripId={trip.id} onChanged={() => { reload(); setPhotosKey((k) => k + 1); }} /></div>
          <MyPhotos tripId={trip.id} refreshKey={photosKey} />
        </>
      )}

      {isOrganizer && <SharePanel tripId={trip.id} />}

      {isOrganizer && trip.members && (
        <Card>
          <h2 className="mb-5 text-2xl font-extrabold tracking-tight text-ink">Members</h2>
          <ul className="space-y-3">
            {trip.members.map((member) => (
              <li key={member.id} className="inset flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 text-sm">
                <span className="flex items-center gap-3 font-bold text-ink">
                  <Avatar name={member.name} />
                  {member.name}
                  <RoleBadge role={member.role} />
                </span>
                <span className="flex flex-wrap items-center gap-2 font-semibold text-ink-muted">
                  {member.role === "member" && (
                    <>
                      <Badge tone={CONSENT_TONE[member.consent_status]}>Face consent: {CONSENT_LABEL[member.consent_status]}</Badge>
                      {member.has_selfie && <Badge tone="accent">Selfie registered</Badge>}
                    </>
                  )}
                  <span>Joined {formatDate(member.joined_at.slice(0, 10))}</span>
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
