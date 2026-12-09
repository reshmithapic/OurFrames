"use client";

import { useCallback, useRef, useState } from "react";
import type { ChangeEvent, DragEvent } from "react";
import { CircleAlert, UploadCloud } from "lucide-react";
import { ACCEPTED_TYPES, ACCEPT_ATTRIBUTE, MAX_UPLOAD_BYTES, MAX_UPLOAD_MB } from "@/constants/limits";
import { photoService } from "@/services/photos";

type Status = "queued" | "uploading" | "uploaded" | "duplicate" | "rejected" | "error";

interface QueueItem {
  id: string;
  name: string;
  status: Status;
  progress: number; // 0..1
  message?: string;
}

const FINISHED: Status[] = ["uploaded", "duplicate", "rejected", "error"];

/** Drag photos onto the box (or pick them); they upload into `folderId`, or the event's top level when it is undefined. */
export function PhotoUploader({ tripId, folderId, onUploaded }: { tripId: string; folderId?: string; onUploaded: () => void }) {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const filesRef = useRef(new Map<string, File>());
  const queueRef = useRef<string[]>([]);
  const runningRef = useRef(false);

  const patch = useCallback((id: string, changes: Partial<QueueItem>) => {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...changes } : item)));
  }, []);

  const run = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    let uploadedAny = false;
    while (queueRef.current.length > 0) {
      const id = queueRef.current.shift() as string;
      const file = filesRef.current.get(id);
      if (!file) continue;
      patch(id, { status: "uploading", progress: 0 });
      try {
        const result = await photoService.upload(tripId, file, (fraction) => patch(id, { progress: fraction }), folderId);
        patch(id, { status: result.status, progress: 1, message: result.error ?? undefined });
        if (result.status === "uploaded") uploadedAny = true;
      } catch (error) {
        patch(id, { status: "error", message: error instanceof Error ? error.message : "Upload failed" });
      } finally {
        filesRef.current.delete(id);
      }
    }
    runningRef.current = false;
    if (uploadedAny) onUploaded();
  }, [tripId, folderId, onUploaded, patch]);

  const addFiles = useCallback(
    (list: FileList | File[]) => {
      const added: QueueItem[] = [];
      for (const file of Array.from(list)) {
        const id = crypto.randomUUID();
        let status: Status = "queued";
        let message: string | undefined;
        if (!ACCEPTED_TYPES.includes(file.type)) {
          status = "rejected";
          message = "Only JPG, PNG or WEBP photos";
        } else if (file.size > MAX_UPLOAD_BYTES) {
          status = "rejected";
          message = `Larger than ${MAX_UPLOAD_MB} MB`;
        } else if (file.size === 0) {
          status = "rejected";
          message = "The file is empty";
        }
        if (status === "queued") {
          filesRef.current.set(id, file);
          queueRef.current.push(id);
        }
        added.push({ id, name: file.name, status, progress: 0, message });
      }
      if (added.length === 0) return;
      // A new drop after everything finished starts a fresh batch, so the bar begins at 0 again.
      setItems((current) => (current.every((i) => FINISHED.includes(i.status)) ? added : [...current, ...added]));
      void run();
    },
    [run],
  );

  function onPick(event: ChangeEvent<HTMLInputElement>) {
    if (event.target.files) addFiles(event.target.files);
    event.target.value = ""; // lets the same file be picked again later
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    addFiles(event.dataTransfer.files);
  }

  const finished = items.filter((i) => FINISHED.includes(i.status)).length;
  const percent = items.length === 0 ? 0 : Math.round(((finished + items.filter((i) => i.status === "uploading").reduce((sum, i) => sum + i.progress, 0)) / items.length) * 100);
  const summary = {
    uploaded: items.filter((i) => i.status === "uploaded").length,
    duplicate: items.filter((i) => i.status === "duplicate").length,
    failed: items.filter((i) => i.status === "rejected" || i.status === "error").length,
  };

  return (
    <section aria-label="Upload photos" className="space-y-3">
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-colors ${
          dragging ? "border-brand-500 bg-brand-50" : "border-brand-200 bg-white/70"
        }`}
      >
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-100 text-brand-600"><UploadCloud className="h-7 w-7" aria-hidden /></span>
        <p className="text-sm text-stone-700">Drag photos here, or</p>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        >
          Choose photos
        </button>
        <input ref={inputRef} type="file" multiple accept={ACCEPT_ATTRIBUTE} onChange={onPick} className="sr-only" aria-label="Choose photos to upload" tabIndex={-1} />
        <p className="text-xs text-stone-500">JPG, PNG or WEBP · up to {MAX_UPLOAD_MB} MB each · duplicates are skipped automatically</p>
      </div>

      {items.length > 0 && (
        <div className="space-y-2 rounded-2xl border border-stone-200/70 bg-white p-4 shadow-soft">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm" aria-live="polite">
            <span className="text-stone-700">
              {finished < items.length ? `Uploading ${finished + 1} of ${items.length}…` : "Upload complete"}
              {summary.uploaded > 0 && finished === items.length && ` · ${summary.uploaded} uploaded`}
              {summary.duplicate > 0 && ` · ${summary.duplicate} duplicate${summary.duplicate === 1 ? "" : "s"} skipped`}
              {summary.failed > 0 && ` · ${summary.failed} failed`}
            </span>
            <span className="font-medium text-stone-900">{percent}%</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-stone-200" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Upload progress">
            <div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${percent}%` }} />
          </div>
          {items.filter((i) => i.status === "rejected" || i.status === "error").map((item) => (
            <p key={item.id} className="flex items-center gap-1.5 text-xs text-red-700">
              <CircleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden /> {item.name}: {item.message ?? "Failed"}
            </p>
          ))}
        </div>
      )}
    </section>
  );
}
