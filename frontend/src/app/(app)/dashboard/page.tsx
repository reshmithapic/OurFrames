"use client";

import Link from "next/link";
import { Images, MapPin, Plus, Plane, Users } from "lucide-react";
import type { ReactNode } from "react";
import { PublicLoginLink } from "@/components/trips/PublicLoginLink";
import { TripCard } from "@/components/trips/TripCard";
import { buttonClasses } from "@/components/ui/Button";
import { Card, EmptyState, ErrorNotice, Skeleton } from "@/components/ui/Card";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/hooks/useAuth";
import { tripService } from "@/services/trips";

const CreateButton = ({ children = "Create event folder" }: { children?: ReactNode }) => (
  <Link href="/trips/new" className={buttonClasses({ variant: "primary" })}>
    <Plus className="h-4 w-4" strokeWidth={2} aria-hidden /> {children}
  </Link>
);

function Stat({ icon, label, value }: { icon: ReactNode; label: string; value: number }) {
  return (
    <Card size="sm" className="flex items-center gap-4">
      <span className="inset flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-accent">{icon}</span>
      <div>
        <p className="text-3xl font-extrabold leading-none tracking-tight text-ink">{value}</p>
        <p className="mt-1.5 text-xs font-semibold text-ink-muted">{label}</p>
      </div>
    </Card>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useAsync(tripService.dashboard);

  return (
    <div className="flex flex-col gap-8">
      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-ink-muted">Dashboard</p>
          <h1 className="mt-1 text-[32px] font-extrabold tracking-tight text-ink sm:text-[40px]">Hi {user?.name.split(" ")[0]}</h1>
          <p className="mt-1 font-medium text-ink-muted">Here&apos;s what&apos;s happening with your trips.</p>
        </div>
        <CreateButton />
      </Card>

      {error && <ErrorNotice message={error.message} onRetry={reload} />}

      <PublicLoginLink showOffline />

      <section aria-label="Summary" className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {loading || !data ? (
          Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-[92px]" />)
        ) : (
          <>
            <Stat icon={<Plane className="h-5 w-5" strokeWidth={2} aria-hidden />} label="Total trips" value={data.total_trips} />
            <Stat icon={<MapPin className="h-5 w-5" strokeWidth={2} aria-hidden />} label="Active trips" value={data.active_trips} />
            <Stat icon={<Images className="h-5 w-5" strokeWidth={2} aria-hidden />} label="Photos uploaded" value={data.total_photos} />
            <Stat icon={<Users className="h-5 w-5" strokeWidth={2} aria-hidden />} label="Participants" value={data.total_participants} />
          </>
        )}
      </section>

      <section aria-label="Recent trips">
        <h2 className="mb-5 text-2xl font-extrabold tracking-tight text-ink">Recent trips</h2>
        {loading && !data ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-56" />
            ))}
          </div>
        ) : data && data.recent_trips.length === 0 ? (
          <EmptyState icon={<Plane className="h-6 w-6" strokeWidth={2} aria-hidden />} title="No trips yet" action={<CreateButton>Create your first event folder</CreateButton>}>
            Create your first event folder, add the photos, then share the QR with everyone.
          </EmptyState>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {data?.recent_trips.map((trip) => <TripCard key={trip.id} trip={trip} />)}
          </div>
        )}
      </section>
    </div>
  );
}
