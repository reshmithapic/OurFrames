import type { ProcessingStatus } from "@/types/api";

const LABELS: Record<ProcessingStatus, { text: string; className: string }> = {
  pending: { text: "Waiting", className: "bg-stone-100 text-stone-700" },
  processing: { text: "Processing", className: "bg-brand-100 text-brand-700" },
  done: { text: "Ready", className: "bg-emerald-100 text-emerald-800" },
  failed: { text: "Failed", className: "bg-red-100 text-red-800" },
};

export function StatusBadge({ status, className = "" }: { status: ProcessingStatus; className?: string }) {
  const { text, className: color } = LABELS[status];
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${color} ${className}`}>{text}</span>;
}
