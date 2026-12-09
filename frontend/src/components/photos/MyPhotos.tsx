"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Download, Heart, Images, Loader2, ScanFace, X } from "lucide-react";
import { DownloadLink } from "@/components/photos/DownloadLink";
import { PhotoViewer } from "@/components/photos/PhotoViewer";
import { Button } from "@/components/ui/Button";
import { Card, EmptyState, ErrorNotice, Skeleton } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";
import { useAsync } from "@/hooks/useAsync";
import { ApiError } from "@/lib/api";
import { folderService } from "@/services/folders";
import { membershipService } from "@/services/membership";
import { myPhotosService } from "@/services/myPhotos";
import { photoService } from "@/services/photos";
import type { MyPhoto } from "@/types/api";

/** The current member's photos: "Is this you?" questions first, then the confirmed gallery with favourites. */
export function MyPhotos({ tripId, refreshKey }: { tripId: string; refreshKey: number }) {
  const toast = useToast();
  const [favouritesOnly, setFavouritesOnly] = useState(false);
  const [more, setMore] = useState<MyPhoto[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  // The photo pop-up: which list it pages through, and where it is.
  const [viewer, setViewer] = useState<{ list: "confirmed" | "uncertain"; index: number } | null>(null);

  // Photos stay hidden until a face scan exists. (The server enforces the same rule: without a scan there are no matches.)
  const loadBoth = useCallback(async () => {
    void refreshKey; // a new key (after a face scan) triggers a reload
    const face = await membershipService.faceStatus(tripId);
    if (!face.consent_current || face.selfie_count === 0) return { scanned: false as const };
    const [confirmed, uncertain] = await Promise.all([
      myPhotosService.list(tripId, "confirmed", { favourites: favouritesOnly }),
      myPhotosService.list(tripId, "uncertain"),
    ]);
    return { scanned: true as const, confirmed, uncertain };
  }, [tripId, refreshKey, favouritesOnly]);
  const { data, error, reload } = useAsync(loadBoth);

  // Photos come from every folder of the event; each one is labelled with the folder it is in.
  const loadFolders = useCallback(() => folderService.list(tripId), [tripId]);
  const { data: folderData, reload: reloadFolders } = useAsync(loadFolders);
  const folderLabel = (folderId: string | null): string | null => {
    if (!folderId || !folderData) return null;
    const names: string[] = [];
    for (let f = folderData.folders.find((x) => x.id === folderId); f; f = f.parent_id ? folderData.folders.find((x) => x.id === f!.parent_id) : undefined) names.unshift(f.name);
    return names.join(" / ") || null;
  };

  const refresh = useCallback(() => {
    setMore([]);
    reload();
  }, [reload]);

  // Matching runs in the background right after a scan. Show a "finding your photos" state, then load the results.
  const [revealedKey, setRevealedKey] = useState(refreshKey);
  const searching = revealedKey !== refreshKey;
  useEffect(() => {
    if (revealedKey === refreshKey) return;
    const timer = setTimeout(() => {
      refresh();
      reloadFolders();
      setRevealedKey(refreshKey);
    }, 2500);
    return () => clearTimeout(timer);
  }, [refresh, reloadFolders, refreshKey, revealedKey]);

  async function decide(item: MyPhoto, decision: "confirm" | "reject") {
    setBusyId(item.photo.id);
    try {
      await myPhotosService.decide(tripId, item.photo.id, decision);
      refresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't save your answer.");
    } finally {
      setBusyId(null);
    }
  }

  async function toggleFavourite(item: MyPhoto) {
    try {
      await photoService.setFavourite(item.photo.id, !item.photo.is_favourite);
      refresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't update your favourites.");
    }
  }

  if (error) return <ErrorNotice message={error.message} onRetry={refresh} />;
  if (!data) return <Skeleton className="h-40" />;

  if (searching) {
    return (
      <div role="status" className="flex flex-col items-center gap-3 rounded-2xl bg-white/80 px-6 py-12 text-center shadow-soft">
        <Loader2 className="h-8 w-8 animate-spin text-brand-600" aria-hidden />
        <p className="font-display text-lg font-semibold text-stone-900">Finding your photos…</p>
        <p className="text-sm text-stone-600">Comparing your face scan with the trip photos.</p>
      </div>
    );
  }
  if (!data.scanned) {
    return (
      <EmptyState icon={<ScanFace className="h-6 w-6" aria-hidden />} title="Your photos are waiting">
        Scan your face above to see the photos you appear in. Nothing is shown until the scan is done.
      </EmptyState>
    );
  }
  const { confirmed, uncertain } = data;
  const firstIds = new Set(confirmed.items.map((i) => i.photo.id));
  const items = [...confirmed.items, ...more.filter((i) => !firstIds.has(i.photo.id))];
  const everything = confirmed.counts.confirmed;

  async function loadMore() {
    setLoadingMore(true);
    try {
      const page = await myPhotosService.list(tripId, "confirmed", { favourites: favouritesOnly, offset: items.length });
      setMore((current) => [...current, ...page.items]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't load more photos.");
    } finally {
      setLoadingMore(false);
    }
  }

  const viewerItems = viewer?.list === "uncertain" ? uncertain.items : items;
  const viewerIndex = viewer ? Math.min(viewer.index, viewerItems.length - 1) : 0;

  return (
    <div className="space-y-4">
      {viewer && viewerItems.length > 0 && (
        <PhotoViewer
          photos={viewerItems.map((i) => i.photo)}
          index={viewerIndex}
          onIndexChange={(index) => setViewer({ list: viewer.list, index })}
          onClose={() => setViewer(null)}
          onToggleFavourite={(photo) => {
            const item = viewerItems.find((i) => i.photo.id === photo.id);
            if (item) void toggleFavourite(item);
          }}
        />
      )}
      {uncertain.items.length > 0 && (
        <Card className="space-y-3">
          <div>
            <h2 className="font-display text-xl font-semibold text-stone-900">Is this you?</h2>
            <p className="text-sm text-stone-600">We&apos;re not sure about these. Your answer decides whether they go in your gallery.</p>
          </div>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {uncertain.items.map((item) => (
              <li key={item.photo.id} className="space-y-2">
                <button type="button" onClick={() => setViewer({ list: "uncertain", index: uncertain.items.indexOf(item) })} aria-label="Open photo" className="block aspect-square w-full overflow-hidden rounded-2xl bg-stone-200 shadow-sm">
                  {/* eslint-disable-next-line @next/next/no-img-element -- needs the session cookie */}
                  <img src={item.photo.thumbnail_url} alt="A photo that might show you" loading="lazy" className="h-full w-full object-cover" />
                </button>
                <div className="flex gap-1.5">
                  <Button className="flex-1 px-2" onClick={() => decide(item, "confirm")} disabled={busyId === item.photo.id} aria-label="Yes, this is me">
                    <Check className="h-4 w-4" aria-hidden /> Me
                  </Button>
                  <Button variant="secondary" className="flex-1 px-2" onClick={() => decide(item, "reject")} disabled={busyId === item.photo.id} aria-label="No, this is not me">
                    <X className="h-4 w-4" aria-hidden /> Not me
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {everything === 0 && !favouritesOnly ? (
        <EmptyState icon={<Images className="h-6 w-6" aria-hidden />} title="Your photos">
          No photos of you yet. When the organizer uploads more photos, the ones you appear in will show up here automatically.
        </EmptyState>
      ) : (
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl font-semibold text-stone-900">Your photos ({everything})</h2>
            <div className="flex gap-2" role="group" aria-label="Filter your photos">
              <Button variant={favouritesOnly ? "secondary" : "primary"} onClick={() => { setMore([]); setFavouritesOnly(false); }} aria-pressed={!favouritesOnly}>
                All
              </Button>
              <Button variant={favouritesOnly ? "primary" : "secondary"} onClick={() => { setMore([]); setFavouritesOnly(true); }} aria-pressed={favouritesOnly}>
                <Heart className="h-4 w-4" aria-hidden /> Favourites ({confirmed.counts.favourites})
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <DownloadLink href={`/api/trips/${tripId}/me/photos/download`} disabled={everything === 0}>
              Download all ({everything})
            </DownloadLink>
            <DownloadLink href={`/api/trips/${tripId}/me/photos/download?scope=favourites`} disabled={confirmed.counts.favourites === 0}>
              Download favourites ({confirmed.counts.favourites})
            </DownloadLink>
          </div>
          {items.length === 0 ? (
            <p className="py-6 text-center text-sm text-stone-600">No favourites yet. Tap the heart on a photo to add it.</p>
          ) : (
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {items.map((item) => (
                <li key={item.photo.id} className="group relative aspect-square overflow-hidden rounded-2xl bg-stone-200 shadow-sm">
                  <button type="button" onClick={() => setViewer({ list: "confirmed", index: items.indexOf(item) })} aria-label="Open photo" className="block h-full w-full">
                    {/* eslint-disable-next-line @next/next/no-img-element -- needs the session cookie */}
                    <img src={item.photo.thumbnail_url} alt="A photo of you" loading="lazy" className="h-full w-full object-cover" />
                  </button>
                  {folderLabel(item.photo.folder_id) && (
                    <span className="pointer-events-none absolute left-1.5 top-1.5 max-w-[70%] truncate rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-medium text-white">
                      {folderLabel(item.photo.folder_id)}
                    </span>
                  )}
                  <button
                    onClick={() => toggleFavourite(item)}
                    aria-label={item.photo.is_favourite ? "Remove from favourites" : "Add to favourites"}
                    aria-pressed={item.photo.is_favourite}
                    className="absolute right-1.5 top-1.5 rounded-full bg-white/90 p-1.5 text-stone-900 shadow-sm hover:bg-white"
                  >
                    <Heart className={`h-4 w-4 ${item.photo.is_favourite ? "fill-red-500 text-red-500" : ""}`} aria-hidden />
                  </button>
                  <div className="absolute inset-x-0 bottom-0 flex justify-between gap-1 bg-gradient-to-t from-black/60 to-transparent p-1.5 opacity-100 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                    <a href={item.photo.image_url} download={item.photo.file_name} aria-label="Download original" className="rounded bg-white/90 p-1 text-stone-900">
                      <Download className="h-4 w-4" aria-hidden />
                    </a>
                    <button onClick={() => decide(item, "reject")} disabled={busyId === item.photo.id} aria-label="Not me, remove this photo" className="rounded bg-white/90 px-2 text-xs font-medium text-stone-900">
                      Not me
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {items.length < confirmed.total && (
            <div className="flex justify-center">
              <Button variant="secondary" onClick={loadMore} loading={loadingMore}>
                Load more ({confirmed.total - items.length} left)
              </Button>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
