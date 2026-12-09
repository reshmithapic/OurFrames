"use client";

import { useCallback, useRef, useState } from "react";
import type { ChangeEvent, DragEvent } from "react";
import { CircleAlert, Loader2, UploadCloud } from "lucide-react";
import { ACCEPTED_TYPES, ACCEPT_ATTRIBUTE, MAX_UPLOAD_BYTES, MAX_UPLOAD_MB } from "@/constants/limits";
import { Button } from "@/components/ui/Button";
import { Progress } from "@/components/ui/Progress";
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
export function PhotoUploader({ tripId, folderId, onUploaded }: { tripId: string; folderId?: string; /** Called once a batch finishes with at least one new photo; gets how many were uploaded. */ onUploaded: (count: number) => void }) {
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
    let uploadedCount = 0;
    while (queueRef.current.length > 0) {
      const id = queueRef.current.shift() as string;
      const file = filesRef.current.get(id);
      if (!file) continue;
      patch(id, { status: "uploading", progress: 0 });
      try {
        const result = await photoService.upload(tripId, file, (fraction) => patch(id, { progress: fraction }), folderId);
        patch(id, { status: result.status, progress: 1, message: result.error ?? undefined });
        if (result.status === "uploaded") uploadedCount += 1;
      } catch (error) {
        patch(id, { status: "error", message: error instanceof Error ? error.message : "Upload failed" });
      } finally {
        filesRef.current.delete(id);
      }
    }
    runningRef.current = false;
    if (uploadedCount > 0) onUploaded(uploadedCount);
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
  const uploading = items.some((i) => !FINISHED.includes(i.status));
  const summary = {
    uploaded: items.filter((i) => i.status === "uploaded").length,
    duplicate: items.filter((i) => i.status === "duplicate").length,
    failed: items.filter((i) => i.status === "rejected" || i.status === "error").length,
  };

  return (
    <section aria-label="Upload photos" className="space-y-4">
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`inset flex flex-col items-center gap-3 rounded-[22px] px-6 py-9 text-center transition-[box-shadow,outline-color] duration-200 ${dragging ? "outline outline-[3px] outline-offset-[-3px] outline-accent" : ""}`}
      >
        <span className="raised-sm flex h-16 w-16 items-center justify-center rounded-full text-accent">
          {uploading ? <Loader2 className="h-7 w-7 animate-spin" strokeWidth={2} aria-hidden /> : <UploadCloud className="h-7 w-7" strokeWidth={2} aria-hidden />}
        </span>
        <p className="text-sm font-semibold text-ink">Drag photos here, or</p>
        <Button type="button" onClick={() => inputRef.current?.click()}>
          {uploading ? "Sending…" : "Choose photos"}
        </Button>
        <input ref={inputRef} type="file" multiple accept={ACCEPT_ATTRIBUTE} onChange={onPick} className="sr-only" aria-label="Choose photos to upload" tabIndex={-1} />
        <p className="text-xs font-medium text-ink-muted">JPG, PNG or WEBP · up to {MAX_UPLOAD_MB} MB each · duplicates are skipped automatically</p>

        {items.length > 0 && (
          <div className="mt-2 w-full max-w-[520px] space-y-2 text-left">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm" aria-live="polite">
              <span className="font-semibold text-ink-muted">
                {finished < items.length ? `Uploading ${finished + 1} of ${items.length}` : "Upload complete"}
                {summary.uploaded > 0 && finished === items.length && ` · ${summary.uploaded} uploaded`}
                {summary.duplicate > 0 && ` · ${summary.duplicate} duplicate${summary.duplicate === 1 ? "" : "s"} skipped`}
                {summary.failed > 0 && ` · ${summary.failed} failed`}
              </span>
              <span className="font-extrabold text-ink">{percent}%</span>
            </div>
            <Progress value={percent} label="Upload progress" />
            {items.filter((i) => i.status === "rejected" || i.status === "error").map((item) => (
              <p key={item.id} className="flex items-center gap-1.5 text-xs font-semibold text-danger">
                <CircleAlert className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden /> {item.name}: {item.message ?? "Failed"}
              </p>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
