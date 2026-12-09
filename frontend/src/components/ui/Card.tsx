import type { HTMLAttributes, ReactNode } from "react";
import { Alert } from "@/components/ui/Alert";

/** Raised surface. `size="sm"` is the smaller, tighter variant. No borders: depth comes from the shadow. */
export function Card({ size = "lg", className = "", ...props }: HTMLAttributes<HTMLDivElement> & { size?: "lg" | "sm" }) {
  const look = size === "sm" ? "raised-sm rounded-[20px] p-5" : "raised rounded-card p-7";
  return <div {...props} className={`${look} ${className}`} />;
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-2xl bg-bg-inset ${className}`} />;
}

/** Dashed, centered empty area: icon tile, title, muted text and an optional primary action. */
export function EmptyState({ icon, title, children, action }: { icon: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-well border-2 border-dashed border-line px-6 py-12 text-center">
      <span className="raised-sm flex h-16 w-16 items-center justify-center rounded-2xl text-accent">{icon}</span>
      <h3 className="text-lg font-extrabold text-ink">{title}</h3>
      {children && <div className="max-w-sm text-sm font-medium text-ink-muted">{children}</div>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

export function ErrorNotice({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Alert tone="danger" role="alert" action={onRetry && <button onClick={onRetry} className="font-bold underline underline-offset-2">Try again</button>}>
      {message}
    </Alert>
  );
}
