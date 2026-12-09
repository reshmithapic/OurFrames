"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Heart, Images, ScanFace } from "lucide-react";
import { DownloadLink } from "@/components/photos/DownloadLink";
import { PhotoViewer } from "@/components/photos/PhotoViewer";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, EmptyState, ErrorNotice, Skeleton } from "@/components/ui/Card";
import { Spinner } from "@/components/ui/Spinner";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import { useAsync } from "@/hooks/useAsync";
import { ApiError } from "@/lib/api";
import { folderService } from "@/services/folders";
import { membershipService } from "@/services/membership";
import { myPhotosService } from "@/services/myPhotos";
import { photoService } from "@/services/photos";
import type { MyPhoto } from "@/types/api";

/** The current member's photos: the confirmed gallery with favourites. */
export function MyPhotos({ tripId, refreshKey }: { tripId: string; refreshKey: number }) {
  const toast = useToast();
  const [favouritesOnly, setFavouritesOnly] = useState(false);
  const [more, setMore] = useState<MyPhoto[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  // The photo pop-up: where it is in the list.
  const [viewer, setViewer] = useState<{ index: number } | null>(null);

  // Photos stay hidden until a face scan exists. (The server enforces the same rule: without a scan there are no matches.)
  const loadBoth = useCallback(async () => {
    void refreshKey; // a new key (after a face scan) triggers a reload
    const face = await membershipService.faceStatus(tripId);
    if (!face.consent_current || face.selfie_count === 0) return { scanned: false as const };
    const confirmed = await myPhotosService.list(tripId, "confirmed", { favourites: favouritesOnly });
    return { scanned: true as const, confirmed };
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
      <Card className="flex flex-col items-center gap-3 px-6 py-12 text-center">
        <Spinner className="h-8 w-8" label="Finding your photos…" />
        <p className="text-lg font-extrabold text-ink">Finding your photos…</p>
        <p className="text-sm font-medium text-ink-muted">Comparing your face scan with the trip photos.</p>
      </Card>
    );
  }
  if (!data.scanned) {
    return (
      <EmptyState icon={<ScanFace className="h-7 w-7" strokeWidth={2} aria-hidden />} title="Your photos are waiting">
        Scan your face above to see the photos you appear in. Nothing is shown until the scan is done.
      </EmptyState>
    );
  }
  const { confirmed } = data;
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

  const viewerIndex = viewer ? Math.min(viewer.index, items.length - 1) : 0;

  return (
    <div className="space-y-4">
      {viewer && items.length > 0 && (
        <PhotoViewer
          photos={items.map((i) => i.photo)}
          index={viewerIndex}
          onIndexChange={(index) => setViewer({ index })}
          onClose={() => setViewer(null)}
          onToggleFavourite={(photo) => {
            const item = items.find((i) => i.photo.id === photo.id);
            if (item) void toggleFavourite(item);
          }}
        />
      )}
      {everything === 0 && !favouritesOnly ? (
        <EmptyState icon={<Images className="h-7 w-7" strokeWidth={2} aria-hidden />} title="Your photos">
          No photos of you yet. When the organizer uploads more photos, the ones you appear in will show up here automatically.
        </EmptyState>
      ) : (
        <Card className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-xl font-extrabold tracking-tight text-ink">Your photos ({everything})</h2>
            <Tabs
              label="Filter your photos"
              prefix="my-photos"
              value={favouritesOnly ? "fav" : "all"}
              onChange={(id) => { setMore([]); setFavouritesOnly(id === "fav"); }}
              tabs={[
                { id: "all", label: "All" },
                { id: "fav", label: `Favourites (${confirmed.counts.favourites})`, icon: <Heart className="h-4 w-4" strokeWidth={2} aria-hidden /> },
              ]}
            />
          </div>
          <div className="flex flex-wrap gap-3">
            <DownloadLink href={`/api/trips/${tripId}/me/photos/download`} disabled={everything === 0}>
              Download all ({everything})
            </DownloadLink>
            <DownloadLink href={`/api/trips/${tripId}/me/photos/download?scope=favourites`} disabled={confirmed.counts.favourites === 0}>
              Download favourites ({confirmed.counts.favourites})
            </DownloadLink>
          </div>
          <div role="tabpanel" aria-labelledby={favouritesOnly ? "my-photos-fav" : "my-photos-all"}>
          {items.length === 0 ? (
            <EmptyState icon={<Heart className="h-7 w-7" strokeWidth={2} aria-hidden />} title="No favourites yet">
              Tap the heart on a photo to add it here.
            </EmptyState>
          ) : (
            <ul className="grid gap-6" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))" }}>
              {items.map((item) => {
                const folder = folderLabel(item.photo.folder_id);
                return (
                  <li key={item.photo.id} className="group raised-sm relative rounded-[18px] p-2 transition-[box-shadow,transform] duration-200 hover:-translate-y-[3px] hover:shadow-raised">
                    <div className="inset relative aspect-square overflow-hidden rounded-xl">
                      <button type="button" onClick={() => setViewer({ index: items.indexOf(item) })} aria-label="Open photo" className="block h-full w-full">
                        {/* eslint-disable-next-line @next/next/no-img-element -- needs the session cookie */}
                        <img src={item.photo.thumbnail_url} alt="A photo of you" loading="lazy" className="h-full w-full object-cover" />
                      </button>
                    </div>
                    <button
                      onClick={() => toggleFavourite(item)}
                      aria-label={item.photo.is_favourite ? "Remove from favourites" : "Add to favourites"}
                      aria-pressed={item.photo.is_favourite}
                      className="raised-sm absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full text-accent transition-shadow active:shadow-pressed"
                    >
                      <Heart className="h-5 w-5" strokeWidth={2} fill={item.photo.is_favourite ? "currentColor" : "none"} aria-hidden />
                    </button>
                    <div className="flex items-center justify-between gap-2 px-1.5 pb-1 pt-2.5">
                      {folder ? <Badge tone="neutral" className="max-w-[60%] truncate">{folder}</Badge> : <span />}
                      <span className="flex items-center gap-1.5">
                        <a href={item.photo.image_url} download={item.photo.file_name} aria-label="Download original" className="raised-sm flex h-11 w-11 items-center justify-center rounded-full text-ink transition-[box-shadow,color] hover:text-accent active:shadow-pressed">
                          <Download className="h-4 w-4" strokeWidth={2} aria-hidden />
                        </a>
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          </div>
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
