"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { TripForm } from "@/components/trips/TripForm";
import { Card } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";
import { tripService } from "@/services/trips";
import type { TripInput } from "@/types/api";

export default function NewTripPage() {
  const router = useRouter();
  const toast = useToast();

  async function create(input: TripInput) {
    const trip = await tripService.create(input);
    toast.success("Trip created.");
    router.push(`/trips/${trip.id}`);
  }

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <Link href="/dashboard" className="inline-flex items-center gap-1 text-sm text-stone-600 hover:text-stone-900">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Back to dashboard
      </Link>
      <Card>
        <h1 className="mb-4 font-display text-2xl font-semibold text-stone-900">Create a trip</h1>
        <TripForm submitLabel="Create trip" onSubmit={create} onCancel={() => router.push("/dashboard")} />
      </Card>
    </div>
  );
}
