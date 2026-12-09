import Link from "next/link";
import { CalendarDays, Images, Users } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { coverFor } from "@/lib/cover";
import { formatDateRange } from "@/lib/format";
import type { Trip } from "@/types/api";

export function RoleBadge({ role }: { role: Trip["my_role"] }) {
  return (
    <Badge tone={role === "organizer" ? "accent" : "neutral"} className="shrink-0">
      {role === "organizer" ? "Organizer" : "Member"}
    </Badge>
  );
}

export function TripCard({ trip }: { trip: Trip }) {
  const dates = formatDateRange(trip.start_date, trip.end_date);
  return (
    <Link
      href={`/trips/${trip.id}`}
      className="raised group block rounded-panel p-2.5 transition-[box-shadow,transform] duration-200 hover:-translate-y-[3px] hover:shadow-raised-lg"
    >
      <div className={`relative flex h-36 items-end overflow-hidden rounded-2xl p-3 ${coverFor(trip.id)}`}>
        {trip.has_banner && (
          // eslint-disable-next-line @next/next/no-img-element -- needs the session cookie
          <img src={`/api/trips/${trip.id}/banner`} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
        )}
        <span className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-ink/60 to-transparent" aria-hidden />
        <span className="relative flex items-center gap-1.5 rounded-full bg-bg/95 px-3 py-1 text-xs font-bold text-ink">
          <Images className="h-3.5 w-3.5" strokeWidth={2} aria-hidden /> {trip.photo_count} {trip.photo_count === 1 ? "photo" : "photos"}
        </span>
      </div>
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-lg font-extrabold leading-snug tracking-tight text-ink">{trip.title}</h3>
          <RoleBadge role={trip.my_role} />
        </div>
        {trip.description && <p className="mt-2 line-clamp-2 text-sm font-medium text-ink-muted">{trip.description}</p>}
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-ink-muted">
          {dates && (
            <span className="flex items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5" strokeWidth={2} aria-hidden /> {dates}
            </span>
          )}
          <span className="flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5" strokeWidth={2} aria-hidden /> {trip.member_count} {trip.member_count === 1 ? "person" : "people"}
          </span>
        </div>
      </div>
    </Link>
  );
}
