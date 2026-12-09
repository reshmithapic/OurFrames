import { Badge } from "@/components/ui/Badge";
import type { ProcessingStatus } from "@/types/api";

const LABELS: Record<ProcessingStatus, { text: string; tone: "accent" | "neutral" | "danger" }> = {
  pending: { text: "Waiting", tone: "neutral" },
  processing: { text: "Processing", tone: "neutral" },
  done: { text: "Ready", tone: "accent" },
  failed: { text: "Failed", tone: "danger" },
};

export function StatusBadge({ status, className = "" }: { status: ProcessingStatus; className?: string }) {
  const { text, tone } = LABELS[status];
  return <Badge tone={tone} className={className}>{text}</Badge>;
}
