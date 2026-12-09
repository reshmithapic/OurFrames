"use client";

import { useCallback, useEffect, useState } from "react";
import { CircleCheck, Images, ListChecks, Trash2, X } from "lucide-react";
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

/** The photos of one folder (null = the event's top level): drag-and-drop upload, browse (paginated), view full size, select and delete (one, several or all), download. */
export function PhotoLibrary({ tripId, folderId, onChanged }: { tripId: string; folderId: string | null; onChanged?: () => void }) {
  const folder = folderId ?? "root";
  const [shareOpen, setShareOpen] = useState(false);
  const [uploadedToast, setUploadedToast] = useState<number | null>(null);
  const toast = useToast();
  const loadFirstPage = useCallback(() => photoService.list(tripId, PAGE_SIZE, 0, false, folder), [tripId, folder]);
  const first = useAsync(loadFirstPage);

  // Pages after the first are appended here; a refresh starts again from page one.
  const [more, setMore] = useState<Photo[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [viewing, setViewing] = useState<number | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Photo | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [retrying, setRetrying] = useState(false);
  // Select mode: pick photos, then delete the picked ones, or every photo in this folder.
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState<"selected" | "all" | null>(null);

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

  // The "N photos uploaded" confirmation fades in and dismisses itself after about 3 seconds.
  useEffect(() => {
    if (uploadedToast === null) return;
    const timer = setTimeout(() => setUploadedToast(null), 3000);
    return () => clearTimeout(timer);
  }, [uploadedToast]);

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
      const page = await photoService.list(tripId, PAGE_SIZE, photos.length, false, folder);
      setMore((current) => [...current, ...page.items]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't load more photos.");
    } finally {
      setLoadingMore(false);
    }
  }

  function toggleSelect(photo: Photo) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(photo.id)) next.delete(photo.id);
      else next.add(photo.id);
      return next;
    });
  }

  function stopSelecting() {
    setSelecting(false);
    setSelected(new Set());
  }

  /** Deletes the given photos a few at a time; returns how many were removed. */
  async function removeMany(ids: string[]): Promise<number> {
    let removed = 0;
    for (let i = 0; i < ids.length; i += 5) {
      const results = await Promise.allSettled(ids.slice(i, i + 5).map((id) => photoService.remove(id)));
      removed += results.filter((r) => r.status === "fulfilled").length;
    }
    return removed;
  }

  async function confirmBulkDelete() {
    if (!bulk) return;
    setDeleting(true);
    try {
      let removed = 0;
      let expected = 0;
      if (bulk === "selected") {
        const ids = [...selected];
        expected = ids.length;
        removed = await removeMany(ids);
      } else {
        // Every photo of this folder: keep taking the first page until none are left (or nothing could be removed).
        expected = total;
        for (;;) {
          const page = await photoService.list(tripId, PAGE_SIZE, 0, false, folder);
          if (page.items.length === 0) break;
          const done = await removeMany(page.items.map((p) => p.id));
          removed += done;
          if (done === 0) break;
        }
      }
      if (removed === expected) toast.success(`${removed} ${removed === 1 ? "photo" : "photos"} deleted.`);
      else toast.error(`Deleted ${removed} of ${expected} photos. Some couldn't be removed.`);
      setBulk(null);
      stopSelecting();
      refresh();
      onChanged?.();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't delete the photos.");
    } finally {
      setDeleting(false);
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

  // Everything on screen is ticked / everything in the folder is ticked (no more pages left to load).
  const allSelected = photos.length > 0 && photos.every((p) => selected.has(p.id));
  const everySelected = allSelected && photos.length >= total;

  return (
    <div className="raised relative space-y-6 rounded-card p-7">
      {uploadedToast !== null && (
        <div role="status" className="raised-sm absolute right-7 top-7 z-10 flex animate-fade-in items-center gap-3 rounded-[14px] px-4 py-3 text-sm font-bold text-ink">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent text-white"><CircleCheck className="h-4 w-4" strokeWidth={2} aria-hidden /></span>
          Success: {uploadedToast} {uploadedToast === 1 ? "photo" : "photos"} uploaded
        </div>
      )}

      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-ink-muted">Gallery</p>
        <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-ink">Photos</h2>
        <p className="mt-1 text-sm font-medium text-ink-muted">
          {total} {total === 1 ? "photo" : "photos"} in this event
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
        onUploaded={(count) => {
          refresh();
          setShareOpen(true);
          setUploadedToast(count);
          onChanged?.();
        }}
      />

      {shareOpen && <SharePanel tripId={tripId} heading="Photos uploaded. Now share with everyone" />}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {selecting ? (
            <>
              <span className="text-sm font-bold text-ink" aria-live="polite">{selected.size} selected</span>
              <Button variant="secondary" size="sm" onClick={() => setSelected(allSelected ? new Set() : new Set(photos.map((p) => p.id)))} disabled={photos.length === 0}>
                {allSelected ? "Unselect all" : "Select all"}
              </Button>
              <Button variant="danger" size="sm" onClick={() => setBulk(everySelected ? "all" : "selected")} disabled={selected.size === 0}>
                <Trash2 className="h-4 w-4" strokeWidth={2} aria-hidden /> {everySelected ? "Delete all" : "Delete selected"} ({everySelected ? total : selected.size})
              </Button>
              <Button variant="ghost" size="sm" onClick={stopSelecting}>
                <X className="h-4 w-4" strokeWidth={2} aria-hidden /> Cancel
              </Button>
            </>
          ) : (
            <Button variant="secondary" size="sm" onClick={() => setSelecting(true)} disabled={photos.length === 0}>
              <ListChecks className="h-4 w-4" strokeWidth={2} aria-hidden /> Select
            </Button>
          )}
        </div>
        <DownloadLink href={`/api/trips/${tripId}/photos/download`} disabled={albumTotal === 0}>
          Download everything (ZIP)
        </DownloadLink>
      </div>

      <div className="space-y-6">
        {first.error && <ErrorNotice message={first.error.message} onRetry={refresh} />}

        {first.loading && !first.data ? (
          <div className="grid gap-6" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))" }}>
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="aspect-square rounded-[18px]" />
            ))}
          </div>
        ) : photos.length === 0 && !first.error ? (
          <EmptyState icon={<Images className="h-7 w-7" strokeWidth={2} aria-hidden />} title="No photos yet">
            Upload the trip photos above. Faces are detected automatically after upload.
          </EmptyState>
        ) : (
          <>
            <PhotoGrid photos={photos} onOpen={setViewing} selecting={selecting} selected={selected} onToggleSelect={toggleSelect} />
            {photos.length < total && (
              <div className="flex justify-center">
                <Button variant="secondary" onClick={loadMore} loading={loadingMore}>
                  Load more ({total - photos.length} left)
                </Button>
              </div>
            )}
          </>
        )}
      </div>

      {viewing !== null && (
        <PhotoViewer photos={photos} index={viewing} onIndexChange={setViewing} onClose={() => setViewing(null)} onDelete={setPendingDelete} />
      )}

      <ConfirmDialog
        open={bulk !== null}
        title={bulk === "all" ? "Delete every photo in this folder?" : "Delete the selected photos?"}
        message={`${bulk === "all" ? `All ${total}` : selected.size} ${(bulk === "all" ? total : selected.size) === 1 ? "photo" : "photos"} will be permanently deleted for everyone in the trip. This can't be undone.`}
        confirmLabel={bulk === "all" ? "Delete all" : "Delete selected"}
        loading={deleting}
        onConfirm={confirmBulkDelete}
        onCancel={() => setBulk(null)}
      />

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
