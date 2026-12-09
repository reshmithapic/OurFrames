import Link from "next/link";
import { CalendarDays, Images, Users } from "lucide-react";
import { coverFor } from "@/lib/cover";
import { formatDateRange } from "@/lib/format";
import type { Trip } from "@/types/api";

export function RoleBadge({ role }: { role: Trip["my_role"] }) {
  return (
    <span
      className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${
        role === "organizer" ? "bg-brand-100 text-brand-700" : "bg-sage-100 text-sage-600"
      }`}
    >
      {role === "organizer" ? "Organizer" : "Member"}
    </span>
  );
}

export function TripCard({ trip }: { trip: Trip }) {
  const dates = formatDateRange(trip.start_date, trip.end_date);
  return (
    <Link
      href={`/trips/${trip.id}`}
      className="group block overflow-hidden rounded-2xl border border-stone-200/70 bg-white shadow-soft transition-all hover:-translate-y-0.5 hover:shadow-lift focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600"
    >
      <div className={`relative flex h-32 items-end overflow-hidden bg-gradient-to-br p-4 ${coverFor(trip.id)}`}>
        {trip.has_banner && (
          // eslint-disable-next-line @next/next/no-img-element -- needs the session cookie
          <img src={`/api/trips/${trip.id}/banner`} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
        )}
        <span className="relative flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-1 text-xs font-medium text-stone-800 backdrop-blur">
          <Images className="h-3.5 w-3.5" aria-hidden /> {trip.photo_count} {trip.photo_count === 1 ? "photo" : "photos"}
        </span>
      </div>
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-display text-lg font-semibold leading-snug text-stone-900">{trip.title}</h3>
          <RoleBadge role={trip.my_role} />
        </div>
        {trip.description && <p className="mt-2 line-clamp-2 text-sm text-stone-600">{trip.description}</p>}
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-500">
          {dates && (
            <span className="flex items-center gap-1">
              <CalendarDays className="h-3.5 w-3.5" aria-hidden /> {dates}
            </span>
          )}
          <span className="flex items-center gap-1">
            <Users className="h-3.5 w-3.5" aria-hidden /> {trip.member_count} {trip.member_count === 1 ? "person" : "people"}
          </span>
        </div>
      </div>
    </Link>
  );
}
