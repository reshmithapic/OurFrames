"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, CircleAlert, Loader2 } from "lucide-react";
import { fetchHealth } from "@/services/health";
import type { HealthResponse } from "@/types/health";

type State =
  | { kind: "loading" }
  | { kind: "ready"; health: HealthResponse }
  | { kind: "error"; message: string };

function Row({ label, ok, detail }: { label: string; ok: boolean; detail?: string }) {
  return (
    <li className="flex items-center justify-between gap-3 py-2">
      <span className="flex items-center gap-2 text-sm text-stone-700">
        {ok ? (
          <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden />
        ) : (
          <CircleAlert className="h-4 w-4 text-amber-600" aria-hidden />
        )}
        {label}
      </span>
      <span className="text-sm text-stone-500">{detail ?? (ok ? "Connected" : "Unavailable")}</span>
    </li>
  );
}

export function SystemStatus() {
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    fetchHealth(controller.signal)
      .then((health) => setState({ kind: "ready", health }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({ kind: "error", message: error instanceof Error ? error.message : "Unknown error" });
      });
    return () => controller.abort();
  }, []);

  return (
    <section aria-live="polite" className="w-full max-w-md rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
      <h2 className="text-sm font-semibold text-stone-900">System status</h2>

      {state.kind === "loading" && (
        <p className="mt-3 flex items-center gap-2 text-sm text-stone-500">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Checking services…
        </p>
      )}

      {state.kind === "error" && (
        <p className="mt-3 text-sm text-red-700">
          Can&apos;t reach the backend. Is it running on port 8000? ({state.message})
        </p>
      )}

      {state.kind === "ready" && (
        <ul className="mt-2 divide-y divide-stone-100">
          <Row label="Frontend" ok detail="Running" />
          <Row label="Backend API" ok={state.health.api === "ok"} />
          <Row
            label="PostgreSQL"
            ok={state.health.database === "ok"}
            detail={state.health.database === "ok" ? (state.health.postgres_version ?? "Connected") : "Unavailable"}
          />
        </ul>
      )}
    </section>
  );
}
