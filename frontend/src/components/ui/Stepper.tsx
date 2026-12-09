import { Check } from "lucide-react";
import { Tooltip } from "@/components/ui/Tooltip";

/**
 * Numbered steps joined by a line. Done and current steps are filled with the accent, upcoming ones are raised outlines.
 * `current` is 0-based; the current step shows its label (or `hint`) in a tooltip.
 */
export function Stepper({ steps, current, hint }: { steps: string[]; current: number; hint?: string }) {
  return (
    <ol aria-label="Progress" className="flex items-center">
      {steps.map((label, index) => {
        const done = index < current;
        const active = index === current;
        const circle = (
          <span
            tabIndex={active ? 0 : undefined}
            aria-current={active ? "step" : undefined}
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-extrabold transition-colors ${
              done || active ? "bg-accent text-white shadow-raised-sm" : "raised-sm text-ink-muted"
            }`}
          >
            {done ? <Check className="h-4 w-4" strokeWidth={3} aria-hidden /> : index + 1}
          </span>
        );
        return (
          <li key={label} className={`flex items-center ${index < steps.length - 1 ? "flex-1" : ""}`}>
            {active ? <Tooltip text={hint ?? label}>{circle}</Tooltip> : circle}
            <span className="sr-only">{label}{done ? " (done)" : active ? " (current)" : ""}</span>
            {index < steps.length - 1 && <span aria-hidden className={`mx-2 h-1 flex-1 rounded-full ${done ? "bg-accent" : "bg-bg-inset shadow-pressed"}`} />}
          </li>
        );
      })}
    </ol>
  );
}
