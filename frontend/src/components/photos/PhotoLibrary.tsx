"use client";

import { useCallback, useEffect, useState } from "react";
import { Heart, Images } from "lucide-react";
import { DownloadLink } from "@/components/photos/DownloadLink";
import { PhotoGrid } from "@/components/photos/PhotoGrid";
import { PhotoUploader } from "@/components/photos/PhotoUploader";
import { PhotoViewer } from "@/components/photos/PhotoViewer";
import { SharePanel } from "@/components/trips/SharePanel";
import { Button } from "@/components/ui/Button";
import { EmptyState, ErrorNotice, Skeleton } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { useAsync } from "@/hooks/useAsync";
import { ApiError } from "@/lib/api";
import { photoService } from "@/services/photos";
import type { Photo } from "@/types/api";

const PAGE_SIZE = 48;

/** The photos of one folder (null = the event's top level): drag-and-drop upload, browse (paginated), view full size, favourite, delete, download. */
export function PhotoLibrary({ tripId, folderId, onChanged }: { tripId: string; folderId: string | null; onChanged?: () => void }) {
  const folder = folderId ?? "root";
  const [shareOpen, setShareOpen] = useState(false);
  const toast = useToast();
  const [favouritesOnly, setFavouritesOnly] = useState(false);
  const loadFirstPage = useCallback(() => photoService.list(tripId, PAGE_SIZE, 0, favouritesOnly, folder), [tripId, favouritesOnly, folder]);
  const first = useAsync(loadFirstPage);

  // Pages after the first are appended here; a refresh starts again from page one.
  const [more, setMore] = useState<Photo[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [viewing, setViewing] = useState<number | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Photo | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [retrying, setRetrying] = useState(false);

  const firstItems = first.data?.items ?? [];
  const photos = [...firstItems, ...more.filter((p) => !firstItems.some((f) => f.id === p.id))];
  const total = Math.max(first.data?.total ?? 0, photos.length);
  const counts = first.data?.status_counts ?? {};
  const albumTotal = Object.values(counts).reduce((a, b) => a + (b ?? 0), 0);
  const waiting = (counts.pending ?? 0) + (counts.processing ?? 0);
  const failed = counts.failed ?? 0;

  const { reload } = first;
  const refresh = useCallback(() => {
    setMore([]);
    reload();
  }, [reload]);

  // While photos are waiting or being analysed, re-check every 3 seconds; stops by itself when none are.
  useEffect(() => {
    if (waiting === 0) return;
    const timer = setInterval(reload, 3000);
    return () => clearInterval(timer);
  }, [waiting, reload]);

  async function retryProcessing() {
    setRetrying(true);
    try {
      const { queued } = await photoService.processPending(tripId);
      toast.success(queued > 0 ? `Face detection started for ${queued} ${queued === 1 ? "photo" : "photos"}.` : "Nothing to process.");
      reload();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't start face detection.");
    } finally {
      setRetrying(false);
    }
  }

  async function loadMore() {
    setLoadingMore(true);
    try {
      const page = await photoService.list(tripId, PAGE_SIZE, photos.length, favouritesOnly, folder);
      setMore((current) => [...current, ...page.items]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't load more photos.");
    } finally {
      setLoadingMore(false);
    }
  }

  async function toggleFavourite(photo: Photo) {
    try {
      await photoService.setFavourite(photo.id, !photo.is_favourite);
      refresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't update your favourites.");
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await photoService.remove(pendingDelete.id);
      toast.success("Photo deleted.");
      setPendingDelete(null);
      setViewing(null);
      refresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't delete the photo.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-semibold text-stone-900">Photos</h2>
        <p className="mt-1 text-sm text-stone-600">
          {total} {total === 1 ? "photo" : "photos"}
          {waiting > 0 && ` · ${waiting} waiting for face processing`}
          {failed > 0 && ` · ${failed} failed`}
        </p>
        {failed + (counts.pending ?? 0) > 0 && (
          <Button variant="secondary" className="mt-3" onClick={retryProcessing} loading={retrying}>
            {failed > 0 ? `Retry face detection (${failed + (counts.pending ?? 0)})` : `Process waiting photos (${counts.pending})`}
          </Button>
        )}
      </div>

      <PhotoUploader
        tripId={tripId}
        folderId={folderId ?? undefined}
        onUploaded={() => {
          refresh();
          setShareOpen(true);
          onChanged?.();
        }}
      />

      {shareOpen && <SharePanel tripId={tripId} heading="Photos uploaded. Now share with everyone" />}

      <div className="flex flex-wrap gap-2">
        <DownloadLink href={`/api/trips/${tripId}/photos/download`} disabled={albumTotal === 0}>
          Download everything (ZIP)
        </DownloadLink>
        <DownloadLink href={`/api/trips/${tripId}/photos/download?scope=favourites`} disabled={(first.data?.favourite_count ?? 0) === 0}>
          My favourites (ZIP)
        </DownloadLink>
      </div>

      <div className="flex gap-2" role="group" aria-label="Filter photos">
        <Button variant={favouritesOnly ? "secondary" : "primary"} onClick={() => { setMore([]); setFavouritesOnly(false); }} aria-pressed={!favouritesOnly}>
          All photos
        </Button>
        <Button variant={favouritesOnly ? "primary" : "secondary"} onClick={() => { setMore([]); setFavouritesOnly(true); }} aria-pressed={favouritesOnly}>
          <Heart className="h-4 w-4" aria-hidden /> My favourites
        </Button>
      </div>

      {first.error && <ErrorNotice message={first.error.message} onRetry={refresh} />}

      {first.loading && !first.data ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {Array.from({ length: 10 }, (_, i) => (
            <Skeleton key={i} className="aspect-square" />
          ))}
        </div>
      ) : photos.length === 0 && !first.error ? (
        <EmptyState icon={<Images className="h-6 w-6" aria-hidden />} title="No photos yet">
          {favouritesOnly ? "Open a photo and tap the heart to add it to your favourites." : "Upload the trip photos above. Faces are detected automatically after upload."}
        </EmptyState>
      ) : (
        <>
          <PhotoGrid photos={photos} onOpen={setViewing} />
          {photos.length < total && (
            <div className="flex justify-center">
              <Button variant="secondary" onClick={loadMore} loading={loadingMore}>
                Load more ({total - photos.length} left)
              </Button>
            </div>
          )}
        </>
      )}

      {viewing !== null && (
        <PhotoViewer photos={photos} index={viewing} onIndexChange={setViewing} onClose={() => setViewing(null)} onDelete={setPendingDelete} onToggleFavourite={toggleFavourite} />
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete this photo?"
        message={`“${pendingDelete?.file_name ?? ""}” will be permanently deleted for everyone in the trip. This can't be undone.`}
        confirmLabel="Delete photo"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
