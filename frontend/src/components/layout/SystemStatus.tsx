"use client";

import { useEffect, useState } from "react";
import { CircleCheck, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card, ErrorNotice } from "@/components/ui/Card";
import { Spinner } from "@/components/ui/Spinner";
import { fetchHealth } from "@/services/health";
import type { HealthResponse } from "@/types/health";

type State =
  | { kind: "loading" }
  | { kind: "ready"; health: HealthResponse }
  | { kind: "error"; message: string };

function Row({ label, ok, detail }: { label: string; ok: boolean; detail?: string }) {
  return (
    <li className="flex items-center justify-between gap-3 py-3">
      <span className="flex items-center gap-2 text-sm font-bold text-ink">
        {ok ? <CircleCheck className="h-4 w-4 text-accent" strokeWidth={2} aria-hidden /> : <TriangleAlert className="h-4 w-4 text-warning" strokeWidth={2} aria-hidden />}
        {label}
      </span>
      <Badge tone={ok ? "accent" : "warning"}>{detail ?? (ok ? "Connected" : "Unavailable")}</Badge>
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
    <Card aria-live="polite" className="w-full max-w-md">
      <h2 className="text-lg font-extrabold tracking-tight text-ink">System status</h2>

      {state.kind === "loading" && (
        <p className="mt-3 flex items-center gap-2 text-sm font-medium text-ink-muted">
          <Spinner className="h-4 w-4" label="Checking services…" /> Checking services…
        </p>
      )}

      {state.kind === "error" && (
        <div className="mt-4">
          <ErrorNotice message={`Can't reach the backend. Is it running on port 8000? (${state.message})`} />
        </div>
      )}

      {state.kind === "ready" && (
        <ul className="mt-2 divide-y divide-line/60">
          <Row label="Frontend" ok detail="Running" />
          <Row label="Backend API" ok={state.health.api === "ok"} />
          <Row
            label="PostgreSQL"
            ok={state.health.database === "ok"}
            detail={state.health.database === "ok" ? (state.health.postgres_version ?? "Connected") : "Unavailable"}
          />
        </ul>
      )}
    </Card>
  );
}
