"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { EventCreator } from "@/components/trips/EventCreator";
import { useToast } from "@/components/ui/Toast";
import { folderService } from "@/services/folders";
import { tripService } from "@/services/trips";
import type { TripInput } from "@/types/api";

export default function NewTripPage() {
  const router = useRouter();
  const toast = useToast();

  async function create(input: TripInput, subFolders: string[]) {
    const trip = await tripService.create(input);
    let failed = 0;
    for (const name of subFolders) {
      try {
        await folderService.create(trip.id, name, null);
      } catch {
        failed += 1;
      }
    }
    if (failed > 0) toast.error(`The event was created, but ${failed} ${failed === 1 ? "folder" : "folders"} couldn't be added. You can add them inside the event.`);
    else toast.success(subFolders.length > 0 ? `Event created with ${subFolders.length} ${subFolders.length === 1 ? "folder" : "folders"}.` : "Event folder created.");
    router.push(`/trips/${trip.id}/photos`); // straight to the drag-and-drop upload
  }

  return (
    <div className="space-y-6">
      <Link href="/dashboard" className="inline-flex items-center gap-1 text-sm text-stone-600 hover:text-stone-900">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Back to dashboard
      </Link>
      <div>
        <h1 className="font-display text-3xl font-semibold text-stone-900">Create an event folder</h1>
        <p className="mt-1 text-stone-600">Name it, optionally set up sub-folders, then drag in your photos.</p>
      </div>
      <EventCreator onCreate={create} onCancel={() => router.push("/dashboard")} />
    </div>
  );
}
