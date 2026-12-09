"use client";

import { useCallback, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { ChevronRight, Folder as FolderIcon, FolderPlus, Pencil, Trash2 } from "lucide-react";
import { PhotoLibrary } from "@/components/photos/PhotoLibrary";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Card, ErrorNotice, Skeleton } from "@/components/ui/Card";
import { Input } from "@/components/ui/Field";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { useAsync } from "@/hooks/useAsync";
import { ApiError } from "@/lib/api";
import { folderService } from "@/services/folders";
import type { Folder, TripDetail } from "@/types/api";

/**
 * The organizer's event folder: sub-folders (nested as deep as you like), a banner, and a drag-and-drop
 * upload area inside whichever folder is open. `folderId` null means the event's top level.
 */
export function FolderBrowser({ trip, folderId, onTripChanged }: { trip: TripDetail; folderId: string | null; onTripChanged: () => void }) {
  const toast = useToast();
  const load = useCallback(() => folderService.list(trip.id), [trip.id]);
  const { data, error, reload } = useAsync(load);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [renaming, setRenaming] = useState<Folder | null>(null);
  const [deleting, setDeleting] = useState<Folder | null>(null);
  const [busy, setBusy] = useState(false);

  if (error) return <ErrorNotice message={error.message} onRetry={reload} />;
  if (!data) return <Skeleton className="h-64" />;

  const folders = data.folders;
  const current = folderId ? folders.find((f) => f.id === folderId) ?? null : null;
  if (folderId && !current) return <ErrorNotice message="Folder not found. It may have been deleted." />;

  const path: Folder[] = [];
  for (let f = current; f; f = f.parent_id ? folders.find((x) => x.id === f!.parent_id) ?? null : null) path.unshift(f);
  const children = folders.filter((f) => f.parent_id === folderId);
  const href = (id: string | null) => (id ? `/trips/${trip.id}/photos?f=${id}` : `/trips/${trip.id}/photos`);

  async function createFolder(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      await folderService.create(trip.id, name, folderId);
      setCreating(false);
      setName("");
      reload();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't create the folder.");
    } finally {
      setSaving(false);
    }
  }

  async function rename(event: FormEvent) {
    event.preventDefault();
    if (!renaming) return;
    setSaving(true);
    try {
      await folderService.rename(renaming.id, name);
      setRenaming(null);
      reload();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't rename the folder.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!deleting) return;
    setBusy(true);
    try {
      await folderService.remove(deleting.id);
      toast.success("Folder deleted.");
      setDeleting(null);
      reload();
      onTripChanged();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't delete the folder.");
    } finally {
      setBusy(false);
    }
  }

  const bannerSrc = current ? `/api/folders/${current.id}/banner` : `/api/trips/${trip.id}/banner`;
  const hasBanner = current ? current.has_banner : trip.has_banner;

  return (
    <div className="space-y-6">
      <Banner
        key={current?.id ?? "root"}
        id={current?.id ?? trip.id}
        src={bannerSrc}
        hasBanner={hasBanner}
        target={current ? { folderId: current.id } : { tripId: trip.id }}
        onChanged={() => {
          reload();
          onTripChanged();
        }}
      >
        <div>
          <h1 className="font-display text-3xl font-semibold text-white drop-shadow sm:text-4xl">{current?.name ?? trip.title}</h1>
          <p className="mt-1 text-sm text-white/90">{current ? "Folder" : "Event folder"} · drop photos below to add them here</p>
        </div>
      </Banner>

      <nav aria-label="Folder path" className="flex flex-wrap items-center gap-1 text-sm text-stone-600">
        <Link href={href(null)} className={`rounded px-1 hover:text-stone-900 ${current ? "" : "font-semibold text-stone-900"}`}>
          {trip.title}
        </Link>
        {path.map((f) => (
          <span key={f.id} className="flex items-center gap-1">
            <ChevronRight className="h-4 w-4 text-stone-400" aria-hidden />
            <Link href={href(f.id)} className={`rounded px-1 hover:text-stone-900 ${f.id === folderId ? "font-semibold text-stone-900" : ""}`}>
              {f.name}
            </Link>
          </span>
        ))}
      </nav>

      <section aria-label="Folders" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-semibold text-stone-900">{current ? "Sub-folders" : "Folders"}</h2>
          <Button variant="secondary" onClick={() => { setName(""); setCreating(true); }}>
            <FolderPlus className="h-4 w-4" aria-hidden /> New {current ? "sub-folder" : "folder"}
          </Button>
        </div>
        {children.length === 0 ? (
          <p className="text-sm text-stone-600">No {current ? "sub-folders" : "folders"} yet. Create one to organise photos, or just drop photos below.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {children.map((f) => (
              <li key={f.id} className="group relative">
                <Link href={href(f.id)} className="flex h-full flex-col gap-2 rounded-2xl border border-stone-200/70 bg-white p-4 shadow-soft transition hover:border-brand-300 hover:shadow-lift">
                  <FolderIcon className="h-8 w-8 text-brand-500" aria-hidden />
                  <span className="truncate font-medium text-stone-900">{f.name}</span>
                  <span className="text-xs text-stone-500">
                    {f.photo_count} {f.photo_count === 1 ? "photo" : "photos"}
                    {folders.some((x) => x.parent_id === f.id) && ` · ${folders.filter((x) => x.parent_id === f.id).length} sub`}
                  </span>
                </Link>
                <div className="absolute right-2 top-2 flex gap-1 opacity-100 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                  <button onClick={() => { setName(f.name); setRenaming(f); }} aria-label={`Rename ${f.name}`} className="rounded-lg bg-white/90 p-1.5 text-stone-700 shadow-sm hover:bg-white">
                    <Pencil className="h-3.5 w-3.5" aria-hidden />
                  </button>
                  <button onClick={() => setDeleting(f)} aria-label={`Delete ${f.name}`} className="rounded-lg bg-white/90 p-1.5 text-red-700 shadow-sm hover:bg-white">
                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Card>
        <PhotoLibrary key={folderId ?? "root"} tripId={trip.id} folderId={folderId} onChanged={() => { reload(); onTripChanged(); }} />
      </Card>

      <Modal open={creating} title={current ? `New sub-folder in “${current.name}”` : "New folder"} onClose={() => setCreating(false)}>
        <form onSubmit={createFolder} className="space-y-4">
          <Input label="Folder name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required autoFocus placeholder="e.g. Day 1, Haldi, Beach" />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setCreating(false)}>Cancel</Button>
            <Button type="submit" loading={saving} disabled={!name.trim()}>Create folder</Button>
          </div>
        </form>
      </Modal>

      <Modal open={renaming !== null} title="Rename folder" onClose={() => setRenaming(null)}>
        <form onSubmit={rename} className="space-y-4">
          <Input label="Folder name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required autoFocus />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setRenaming(null)}>Cancel</Button>
            <Button type="submit" loading={saving} disabled={!name.trim()}>Save</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleting !== null}
        title="Delete this folder?"
        message={`“${deleting?.name ?? ""}”, its sub-folders and every photo inside will be permanently deleted. This can't be undone.`}
        confirmLabel="Delete folder"
        loading={busy}
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
