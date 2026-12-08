"use client";

import { useEffect } from "react";
import { ChevronLeft, ChevronRight, Download, Heart, Trash2, X } from "lucide-react";
import { StatusBadge } from "@/components/photos/StatusBadge";
import { formatBytes } from "@/lib/format";
import type { Photo } from "@/types/api";

interface PhotoViewerProps {
  photos: Photo[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  onDelete: (photo: Photo) => void;
  onToggleFavourite?: (photo: Photo) => void;
}

export function PhotoViewer({ photos, index, onIndexChange, onClose, onDelete, onToggleFavourite }: PhotoViewerProps) {
  const photo = photos[index];
  const hasPrev = index > 0;
  const hasNext = index < photos.length - 1;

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

  const iconButton = "rounded-full bg-white/10 p-2 text-white hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white";

  return (
    <div role="dialog" aria-modal="true" aria-label={photo.file_name} className="fixed inset-0 z-40 flex flex-col bg-black/90">
      <div className="flex items-center justify-between gap-3 p-3 text-white">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{photo.file_name}</p>
          <p className="flex items-center gap-2 text-xs text-white/70">
            {index + 1} of {photos.length} · {photo.width}×{photo.height} · {formatBytes(photo.file_size)}
            <StatusBadge status={photo.processing_status} />
            {photo.processing_status === "done" && photo.faces_detected !== null && (
              <span>
                {photo.faces_detected} {photo.faces_detected === 1 ? "face" : "faces"}
              </span>
            )}
          </p>
          {photo.processing_status === "failed" && photo.processing_error && (
            <p className="text-xs text-red-300">{photo.processing_error}</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {onToggleFavourite && (
            <button onClick={() => onToggleFavourite(photo)} className={iconButton} aria-label={photo.is_favourite ? "Remove from favourites" : "Add to favourites"} aria-pressed={photo.is_favourite}>
              <Heart className={`h-5 w-5 ${photo.is_favourite ? "fill-red-500 text-red-500" : ""}`} aria-hidden />
            </button>
          )}
          <a href={photo.image_url} download={photo.file_name} className={iconButton} aria-label="Download original">
            <Download className="h-5 w-5" aria-hidden />
          </a>
          <button onClick={() => onDelete(photo)} className={iconButton} aria-label="Delete photo">
            <Trash2 className="h-5 w-5" aria-hidden />
          </button>
          <button onClick={onClose} className={iconButton} aria-label="Close viewer" autoFocus>
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center px-12 pb-4">
        {hasPrev && (
          <button onClick={() => onIndexChange(index - 1)} aria-label="Previous photo" className={`absolute left-2 ${iconButton}`}>
            <ChevronLeft className="h-6 w-6" aria-hidden />
          </button>
        )}
        {/* eslint-disable-next-line @next/next/no-img-element -- original-quality image from the authorized API */}
        <img key={photo.id} src={photo.image_url} alt={photo.file_name} className="max-h-full max-w-full object-contain" />
        {hasNext && (
          <button onClick={() => onIndexChange(index + 1)} aria-label="Next photo" className={`absolute right-2 ${iconButton}`}>
            <ChevronRight className="h-6 w-6" aria-hidden />
          </button>
        )}
      </div>
    </div>
  );
}
