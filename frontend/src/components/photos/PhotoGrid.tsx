import { Check } from "lucide-react";
import { StatusBadge } from "@/components/photos/StatusBadge";
import type { Photo } from "@/types/api";

interface PhotoGridProps {
  photos: Photo[];
  onOpen: (index: number) => void;
  /** Select mode: tapping a photo (or its tick) selects it instead of opening it. */
  selecting?: boolean;
  selected?: ReadonlySet<string>;
  onToggleSelect?: (photo: Photo) => void;
}

/** Thumbnails are loaded lazily from the authorized API; the original is only fetched in the viewer. */
export function PhotoGrid({ photos, onOpen, selecting = false, selected, onToggleSelect }: PhotoGridProps) {
  return (
    <ul className="grid gap-6" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))" }}>
      {photos.map((photo, index) => {
        const isSelected = selected?.has(photo.id) ?? false;
        return (
          <li key={photo.id} className={`raised-sm relative rounded-[18px] p-2 transition-[box-shadow,transform] duration-200 hover:-translate-y-[3px] hover:shadow-raised ${isSelected ? "ring-2 ring-accent" : ""}`}>
            <div className="relative aspect-square overflow-hidden rounded-xl bg-bg-inset">
              <button
                onClick={() => (selecting ? onToggleSelect?.(photo) : onOpen(index))}
                aria-label={selecting ? `${isSelected ? "Deselect" : "Select"} ${photo.file_name}` : `Open ${photo.file_name}`}
                className="block h-full w-full focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[-3px] focus-visible:outline-accent"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- images need the session cookie, which next/image's optimiser does not forward */}
                <img src={photo.thumbnail_url} alt={photo.file_name} loading="lazy" decoding="async" className="h-full w-full object-cover" />
              </button>
            </div>
            {selecting && (
              <button
                type="button"
                onClick={() => onToggleSelect?.(photo)}
                aria-pressed={isSelected}
                aria-label={`${isSelected ? "Deselect" : "Select"} ${photo.file_name}`}
                className={`absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full shadow-raised-sm transition-colors duration-200 ${isSelected ? "bg-accent text-white" : "bg-bg/95 text-transparent"}`}
              >
                <Check className="h-5 w-5" strokeWidth={3} aria-hidden />
              </button>
            )}
            <div className="flex items-center justify-between gap-2 px-1.5 pb-1 pt-2.5">
              <span className="truncate text-[13px] font-bold text-ink" title={photo.file_name}>{photo.file_name}</span>
              <StatusBadge status={photo.processing_status} className="shrink-0" />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
