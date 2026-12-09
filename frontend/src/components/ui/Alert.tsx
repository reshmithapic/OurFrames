import { CircleAlert, Info, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

const tones = {
  info: { box: "bg-accent text-white", Icon: Info },
  danger: { box: "bg-danger text-white", Icon: CircleAlert },
  warning: { box: "bg-warning-soft text-warning", Icon: TriangleAlert },
};

/** Full-width message banner. `info` is the default accent banner (white text on teal). */
export function Alert({ tone = "info", action, role, children }: { tone?: keyof typeof tones; action?: ReactNode; role?: "alert" | "status"; children: ReactNode }) {
  const { box, Icon } = tones[tone];
  return (
    <div role={role} className={`flex items-center justify-between gap-4 rounded-2xl px-4 py-3 text-sm font-semibold shadow-raised-sm ${box}`}>
      <span className="flex items-center gap-3">
        <Icon className="h-5 w-5 shrink-0" strokeWidth={2} aria-hidden />
        <span>{children}</span>
      </span>
      {action}
    </div>
  );
}
