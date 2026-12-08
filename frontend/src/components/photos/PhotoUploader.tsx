"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ChangeEvent, DragEvent } from "react";
import { CheckCircle2, CircleAlert, CopyCheck, Loader2, UploadCloud, X } from "lucide-react";
import { ACCEPTED_TYPES, ACCEPT_ATTRIBUTE, MAX_UPLOAD_BYTES, MAX_UPLOAD_MB } from "@/constants/limits";
import { formatBytes } from "@/lib/format";
import { photoService } from "@/services/photos";

type Status = "queued" | "uploading" | "uploaded" | "duplicate" | "rejected" | "error";

interface QueueItem {
  id: string;
  name: string;
  size: number;
  previewUrl: string;
  status: Status;
  progress: number; // 0..1
  message?: string;
}

const FINISHED: Status[] = ["uploaded", "duplicate", "rejected", "error"];

function StatusLine({ item }: { item: QueueItem }) {
  switch (item.status) {
    case "queued":
      return <span className="text-stone-500">Waiting…</span>;
    case "uploading":
      return (
        <span className="flex items-center gap-1 text-brand-700">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> {Math.round(item.progress * 100)}%
        </span>
      );
    case "uploaded":
      return (
        <span className="flex items-center gap-1 text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Uploaded
        </span>
      );
    case "duplicate":
      return (
        <span className="flex items-center gap-1 text-amber-700">
          <CopyCheck className="h-3.5 w-3.5" aria-hidden /> Already in this trip
        </span>
      );
    default:
      return (
        <span className="flex items-center gap-1 text-red-700">
          <CircleAlert className="h-3.5 w-3.5" aria-hidden /> {item.message ?? "Failed"}
        </span>
      );
  }
}

export function PhotoUploader({ tripId, onUploaded }: { tripId: string; onUploaded: () => void }) {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const filesRef = useRef(new Map<string, File>());
  const queueRef = useRef<string[]>([]);
  const runningRef = useRef(false);
  const urlsRef = useRef(new Map<string, string>());

  const patch = useCallback((id: string, changes: Partial<QueueItem>) => {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...changes } : item)));
  }, []);

  // Release preview object URLs when leaving the page.
  useEffect(() => {
    const urls = urlsRef.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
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
        const result = await photoService.upload(tripId, file, (fraction) => patch(id, { progress: fraction }));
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
  }, [tripId, onUploaded, patch]);

  const addFiles = useCallback(
    (list: FileList | File[]) => {
      const added: QueueItem[] = [];
      for (const file of Array.from(list)) {
        const id = crypto.randomUUID();
        const previewUrl = URL.createObjectURL(file);
        urlsRef.current.set(id, previewUrl);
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
        added.push({ id, name: file.name, size: file.size, previewUrl, status, progress: 0, message });
      }
      if (added.length === 0) return;
      setItems((current) => [...current, ...added]);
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

  function clearFinished() {
    setItems((current) => {
      current
        .filter((item) => FINISHED.includes(item.status))
        .forEach((item) => {
          const url = urlsRef.current.get(item.id);
          if (url) URL.revokeObjectURL(url);
          urlsRef.current.delete(item.id);
        });
      return current.filter((item) => !FINISHED.includes(item.status));
    });
  }

  const finished = items.filter((i) => FINISHED.includes(i.status)).length;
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
        <div className="rounded-2xl border border-stone-200/70 bg-white p-4 shadow-soft">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm" aria-live="polite">
            <span className="text-stone-700">
              {summary.uploaded} uploaded
              {summary.duplicate > 0 && ` · ${summary.duplicate} duplicate${summary.duplicate === 1 ? "" : "s"}`}
              {summary.failed > 0 && ` · ${summary.failed} failed`}
              {finished < items.length && ` · ${items.length - finished} remaining`}
            </span>
            {finished > 0 && (
              <button onClick={clearFinished} className="text-stone-500 underline underline-offset-2 hover:text-stone-800">
                Clear finished
              </button>
            )}
          </div>
          <ul className="max-h-72 space-y-2 overflow-y-auto">
            {items.map((item) => (
              <li key={item.id} className="flex items-center gap-3 text-sm">
                {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview; next/image can't optimise blob: URLs */}
                <img src={item.previewUrl} alt="" className="h-10 w-10 shrink-0 rounded object-cover" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-stone-900">{item.name}</p>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-stone-400">{formatBytes(item.size)}</span>
                    <StatusLine item={item} />
                  </div>
                  {item.status === "uploading" && (
                    <div className="mt-1 h-1 overflow-hidden rounded bg-stone-200" role="progressbar" aria-valuenow={Math.round(item.progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={`Uploading ${item.name}`}>
                      <div className="h-full bg-brand-500 transition-all" style={{ width: `${item.progress * 100}%` }} />
                    </div>
                  )}
                </div>
                {FINISHED.includes(item.status) && (
                  <button
                    onClick={() => setItems((current) => current.filter((i) => i.id !== item.id))}
                    aria-label={`Dismiss ${item.name}`}
                    className="rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                  >
                    <X className="h-4 w-4" aria-hidden />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
