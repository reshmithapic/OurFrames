import { StatusBadge } from "@/components/photos/StatusBadge";
import type { Photo } from "@/types/api";

interface PhotoGridProps {
  photos: Photo[];
  onOpen: (index: number) => void;
}

/** Thumbnails are loaded lazily from the authorized API; the original is only fetched in the viewer. */
export function PhotoGrid({ photos, onOpen }: PhotoGridProps) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
      {photos.map((photo, index) => (
        <li key={photo.id} className="relative aspect-square overflow-hidden rounded-2xl bg-stone-200 shadow-sm transition-shadow hover:shadow-lift">
          <button
            onClick={() => onOpen(index)}
            aria-label={`Open ${photo.file_name}`}
            className="block h-full w-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- images need the session cookie, which next/image's optimiser does not forward */}
            <img src={photo.thumbnail_url} alt={photo.file_name} loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-300 hover:scale-105" />
          </button>
          <StatusBadge status={photo.processing_status} className="pointer-events-none absolute bottom-1.5 left-1.5 shadow-sm" />
        </li>
      ))}
    </ul>
  );
}
