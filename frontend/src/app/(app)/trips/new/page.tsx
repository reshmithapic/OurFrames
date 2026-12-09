"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { buttonClasses } from "@/components/ui/Button";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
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
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center gap-4">
        <Link href="/dashboard" className={buttonClasses({ variant: "secondary" })}>
          <ArrowLeft className="h-4 w-4" strokeWidth={2} aria-hidden /> Back to dashboard
        </Link>
        <Breadcrumbs items={[{ label: "Events", href: "/dashboard" }, { label: "New event" }]} />
      </div>
      <div>
        <h1 className="text-[32px] font-extrabold tracking-tight text-ink sm:text-[40px]">Create an event folder</h1>
        <p className="mt-1 font-medium text-ink-muted">Name it, optionally set up sub-folders, then drag in your photos.</p>
      </div>
      <EventCreator onCreate={create} onCancel={() => router.push("/dashboard")} />
    </div>
  );
}
