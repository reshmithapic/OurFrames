"use client";

import { useCallback, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, Folder as FolderIcon, FolderOpen, FolderPlus, Pencil, Trash2 } from "lucide-react";
import { PhotoLibrary } from "@/components/photos/PhotoLibrary";
import { Banner } from "@/components/ui/Banner";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { ErrorNotice, Skeleton } from "@/components/ui/Card";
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
export function FolderBrowser({ trip, folderId, backHref, onTripChanged }: { trip: TripDetail; folderId: string | null; backHref: string; onTripChanged: () => void }) {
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

  const photoCount = current ? current.photo_count : trip.photo_count;
  const iconBtn = "flex h-9 w-9 items-center justify-center rounded-full bg-bg shadow-raised-sm transition-[box-shadow] duration-200 active:shadow-pressed";

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center gap-4">
        <Link href={backHref} className={buttonClasses({ variant: "secondary" })}>
          <ArrowLeft className="h-4 w-4" strokeWidth={2} aria-hidden /> Back to event
        </Link>
        <Breadcrumbs
          items={[
            { label: "Events", href: "/dashboard" },
            { label: trip.title, href: `/trips/${trip.id}` },
            { label: "Photos", href: href(null) },
            ...path.map((f) => ({ label: f.name, href: href(f.id) })),
          ]}
        />
      </div>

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
        <div className="space-y-3">
          <span className="inline-block rounded-full bg-bg/90 px-3 py-1 text-xs font-bold text-accent">{current ? "Folder" : "Event folder"}</span>
          <h1 className="text-[32px] font-extrabold leading-tight tracking-tight text-white drop-shadow sm:text-[40px]">{current?.name ?? trip.title}</h1>
          <p className="text-sm font-semibold text-white/90">
            Drop photos below to add them here · {photoCount} {photoCount === 1 ? "photo" : "photos"} · {children.length} {children.length === 1 ? "folder" : "folders"}
          </p>
        </div>
      </Banner>

      <section aria-label="Folders" className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-ink-muted">Organize</p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-ink">{current ? "Sub-folders" : "Folders"}</h2>
          </div>
          <Button variant="secondary" onClick={() => { setName(""); setCreating(true); }}>
            <FolderPlus className="h-4 w-4" strokeWidth={2} aria-hidden /> New {current ? "sub-folder" : "folder"}
          </Button>
        </div>
        {children.length === 0 ? (
          <p className="text-sm font-medium text-ink-muted">No {current ? "sub-folders" : "folders"} yet. Create one to organise photos, or just drop photos below.</p>
        ) : (
          <ul className="grid gap-6" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))" }}>
            {children.map((f) => {
              const empty = f.photo_count === 0;
              const subs = folders.filter((x) => x.parent_id === f.id).length;
              return (
                <li key={f.id} className="group relative">
                  <Link href={href(f.id)} className="raised flex h-full flex-col gap-4 rounded-panel p-[22px] transition-shadow duration-200 hover:shadow-raised-lg">
                    <span className="flex items-start justify-between gap-3">
                      <span className="inset flex h-[52px] w-[52px] items-center justify-center rounded-2xl text-accent">
                        {empty ? <FolderIcon className="h-6 w-6 text-ink-disabled" strokeWidth={2} aria-hidden /> : <FolderOpen className="h-6 w-6" strokeWidth={2} aria-hidden />}
                      </span>
                      <Badge tone={empty ? "neutral" : "accent"}>{empty ? "Empty" : "Active"}</Badge>
                    </span>
                    <span className="block">
                      <span className="block truncate text-[17px] font-extrabold text-ink">{f.name}</span>
                      <span className="mt-0.5 block text-sm font-medium text-ink-muted">
                        {f.photo_count} {f.photo_count === 1 ? "photo" : "photos"}
                        {subs > 0 && ` · ${subs} sub`}
                      </span>
                    </span>
                  </Link>
                  <div className="absolute bottom-4 right-4 flex gap-2 opacity-100 sm:opacity-0 sm:transition-opacity sm:duration-200 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                    <button onClick={() => { setName(f.name); setRenaming(f); }} aria-label={`Rename ${f.name}`} className={`${iconBtn} text-ink`}>
                      <Pencil className="h-4 w-4" strokeWidth={2} aria-hidden />
                    </button>
                    <button onClick={() => setDeleting(f)} aria-label={`Delete ${f.name}`} className={`${iconBtn} text-danger`}>
                      <Trash2 className="h-4 w-4" strokeWidth={2} aria-hidden />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <PhotoLibrary key={folderId ?? "root"} tripId={trip.id} folderId={folderId} onChanged={() => { reload(); onTripChanged(); }} />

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
