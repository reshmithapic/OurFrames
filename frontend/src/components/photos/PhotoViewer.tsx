"use client";

import { useEffect, useRef } from "react";
import type { PointerEvent } from "react";
import { ChevronLeft, ChevronRight, Download, Heart, Trash2, X } from "lucide-react";
import { StatusBadge } from "@/components/photos/StatusBadge";
import { formatBytes } from "@/lib/format";
import type { Photo } from "@/types/api";

interface PhotoViewerProps {
  photos: Photo[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  /** Organizer only: shows the delete button and the processing details. */
  onDelete?: (photo: Photo) => void;
  onToggleFavourite?: (photo: Photo) => void;
}

const SWIPE_PX = 50;

/**
 * A pop-up card over the page showing one photo. Move to the next or previous photo with the arrow buttons,
 * the keyboard arrows, or by swiping / dragging with a finger or the mouse. Escape, the X, or a click outside closes it.
 */
export function PhotoViewer({ photos, index, onIndexChange, onClose, onDelete, onToggleFavourite }: PhotoViewerProps) {
  const photo = photos[index];
  const hasPrev = index > 0;
  const hasNext = index < photos.length - 1;
  const dragStart = useRef<number | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      else if (event.key === "ArrowLeft" && hasPrev) onIndexChange(index - 1);
      else if (event.key === "ArrowRight" && hasNext) onIndexChange(index + 1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [index, hasPrev, hasNext, onIndexChange, onClose]);

  if (!photo) return null;

  function onPointerDown(event: PointerEvent) {
    dragStart.current = event.clientX;
  }

  function onPointerUp(event: PointerEvent) {
    if (dragStart.current === null) return;
    const dx = event.clientX - dragStart.current;
    dragStart.current = null;
    if (dx <= -SWIPE_PX && hasNext) onIndexChange(index + 1);
    else if (dx >= SWIPE_PX && hasPrev) onIndexChange(index - 1);
  }

  const iconButton = "raised-sm flex h-11 w-11 items-center justify-center rounded-full text-ink transition-[box-shadow,color] duration-200 hover:text-accent active:shadow-pressed";
  const arrow = "raised-sm absolute top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-ink transition-[box-shadow,color] duration-200 hover:text-accent active:shadow-pressed";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={photo.file_name}
      onClick={onClose}
      className="fixed inset-0 z-40 flex items-center justify-center bg-ink/40 p-3 backdrop-blur-sm sm:p-6"
    >
      <div onClick={(event) => event.stopPropagation()} className="raised flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-card">
        <div className="flex items-center justify-between gap-3 px-5 py-4">
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold text-ink">{photo.file_name}</p>
            <p className="flex flex-wrap items-center gap-2 text-xs font-medium text-ink-muted">
              {index + 1} of {photos.length}
              {onDelete && (
                <>
                  · {photo.width}×{photo.height} · {formatBytes(photo.file_size)}
                  <StatusBadge status={photo.processing_status} />
                  {photo.processing_status === "done" && photo.faces_detected !== null && (
                    <span>
                      {photo.faces_detected} {photo.faces_detected === 1 ? "face" : "faces"}
                    </span>
                  )}
                </>
              )}
            </p>
            {onDelete && photo.processing_status === "failed" && photo.processing_error && <p className="text-xs font-semibold text-danger">{photo.processing_error}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {onToggleFavourite && (
              <button onClick={() => onToggleFavourite(photo)} className={iconButton} aria-label={photo.is_favourite ? "Remove from favourites" : "Add to favourites"} aria-pressed={photo.is_favourite}>
                <Heart className={`h-5 w-5 ${photo.is_favourite ? "fill-accent text-accent" : ""}`} strokeWidth={2} aria-hidden />
              </button>
            )}
            <a href={photo.image_url} download={photo.file_name} className={iconButton} aria-label="Download original">
              <Download className="h-5 w-5" strokeWidth={2} aria-hidden />
            </a>
            {onDelete && (
              <button onClick={() => onDelete(photo)} className={iconButton} aria-label="Delete photo">
                <Trash2 className="h-5 w-5" strokeWidth={2} aria-hidden />
              </button>
            )}
            <button onClick={onClose} className={iconButton} aria-label="Close" autoFocus>
              <X className="h-5 w-5" strokeWidth={2} aria-hidden />
            </button>
          </div>
        </div>

        <div
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerCancel={() => (dragStart.current = null)}
          className="inset relative mx-3 mb-3 flex min-h-0 flex-1 touch-pan-y select-none items-center justify-center overflow-hidden rounded-panel"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- original-quality image from the authorized API */}
          <img key={photo.id} src={photo.image_url} alt={photo.file_name} draggable={false} className="max-h-[75vh] w-auto max-w-full object-contain" />
          {hasPrev && (
            <button onClick={() => onIndexChange(index - 1)} aria-label="Previous photo" className={`left-4 ${arrow}`}>
              <ChevronLeft className="h-6 w-6" strokeWidth={2} aria-hidden />
            </button>
          )}
          {hasNext && (
            <button onClick={() => onIndexChange(index + 1)} aria-label="Next photo" className={`right-4 ${arrow}`}>
              <ChevronRight className="h-6 w-6" strokeWidth={2} aria-hidden />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
