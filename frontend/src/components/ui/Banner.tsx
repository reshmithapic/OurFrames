"use client";

import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { ImagePlus } from "lucide-react";
import { buttonClasses } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { ApiError } from "@/lib/api";
import { coverFor } from "@/lib/cover";
import { folderService } from "@/services/folders";

/** Header picture of an event or folder in a raised frame. The organizer can replace it; without one a soft cover gradient is shown. */
export function Banner({
  id,
  src,
  hasBanner,
  target,
  onChanged,
  children,
}: {
  id: string;
  src: string;
  hasBanner: boolean;
  /** Set for the organizer: where a new banner is uploaded. */
  target?: { tripId: string } | { folderId: string };
  onChanged: () => void;
  children: ReactNode;
}) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);

  async function pick(file: File | undefined) {
    if (!file || !target) return;
    setBusy(true);
    try {
      await folderService.setBanner(target, file);
      setVersion((v) => v + 1);
      onChanged();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't upload the banner.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="raised rounded-card p-2.5">
      <div className={`relative min-h-[250px] overflow-hidden rounded-panel ${coverFor(id)}`}>
        {hasBanner && (
          // eslint-disable-next-line @next/next/no-img-element -- needs the session cookie
          <img src={`${src}?v=${version}`} alt="" className="absolute inset-0 h-full w-full object-cover" />
        )}
        <div className="relative flex min-h-[250px] flex-wrap items-end justify-between gap-4 bg-gradient-to-t from-ink/80 via-ink/20 to-transparent p-6 pt-24 sm:p-8">{children}</div>
        {target && (
          <>
            <button type="button" onClick={() => input.current?.click()} disabled={busy} className={buttonClasses({ variant: "secondary", size: "sm", className: "absolute right-4 top-4" })}>
              <ImagePlus className="h-4 w-4" strokeWidth={2} aria-hidden /> {busy ? "Uploading…" : hasBanner ? "Change banner" : "Add banner"}
            </button>
            <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label="Choose a banner image" tabIndex={-1} onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
          </>
        )}
      </div>
    </div>
  );
}
