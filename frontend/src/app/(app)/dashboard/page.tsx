"use client";

import Link from "next/link";
import { Images, MapPin, Plus, Plane, Users } from "lucide-react";
import type { ReactNode } from "react";
import { TripCard } from "@/components/trips/TripCard";
import { Card, EmptyState, ErrorNotice, Skeleton } from "@/components/ui/Card";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/hooks/useAuth";
import { tripService } from "@/services/trips";

const CreateButton = ({ children = "Create event folder" }: { children?: ReactNode }) => (
  <Link
    href="/trips/new"
    className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-700"
  >
    <Plus className="h-4 w-4" aria-hidden /> {children}
  </Link>
);

function Stat({ icon, label, value }: { icon: ReactNode; label: string; value: number }) {
  return (
    <Card className="flex items-center gap-3 p-4">
      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-100 text-brand-600">{icon}</span>
      <div>
        <p className="font-display text-3xl font-semibold leading-none text-stone-900">{value}</p>
        <p className="mt-1 text-xs text-stone-500">{label}</p>
      </div>
    </Card>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useAsync(tripService.dashboard);

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-gradient-to-br from-brand-100 via-orange-50 to-cream-50 p-6 shadow-soft sm:p-8">
        <div>
          <h1 className="font-display text-3xl font-semibold text-stone-900">Hi {user?.name.split(" ")[0]} 👋</h1>
          <p className="mt-1 text-stone-600">Here&apos;s what&apos;s happening with your trips.</p>
        </div>
        <CreateButton />
      </div>

      {error && <ErrorNotice message={error.message} onRetry={reload} />}

      <section aria-label="Summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {loading || !data ? (
          Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-[74px]" />)
        ) : (
          <>
            <Stat icon={<Plane className="h-5 w-5" aria-hidden />} label="Total trips" value={data.total_trips} />
            <Stat icon={<MapPin className="h-5 w-5" aria-hidden />} label="Active trips" value={data.active_trips} />
            <Stat icon={<Images className="h-5 w-5" aria-hidden />} label="Photos uploaded" value={data.total_photos} />
            <Stat icon={<Users className="h-5 w-5" aria-hidden />} label="Participants" value={data.total_participants} />
          </>
        )}
      </section>

      <section aria-label="Recent trips">
        <h2 className="mb-4 font-display text-xl font-semibold text-stone-900">Recent trips</h2>
        {loading && !data ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-48" />
            ))}
          </div>
        ) : data && data.recent_trips.length === 0 ? (
          <EmptyState icon={<Plane className="h-6 w-6" aria-hidden />} title="No trips yet">
            <p className="mb-4">Create your first event folder, add the photos, then share the QR with everyone.</p>
            <CreateButton>Create your first event folder</CreateButton>
          </EmptyState>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data?.recent_trips.map((trip) => <TripCard key={trip.id} trip={trip} />)}
          </div>
        )}
      </section>
    </div>
  );
}
