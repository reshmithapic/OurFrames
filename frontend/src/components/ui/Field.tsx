import { useId } from "react";
import { Check, ChevronDown } from "lucide-react";
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

const control =
  "inset block w-full rounded-xl border-0 px-4 text-sm font-medium text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent disabled:text-ink-disabled disabled:cursor-not-allowed aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-danger";

interface FieldProps {
  label: string;
  hint?: string;
  /** Shown in danger colour below the control; also marks it invalid. */
  error?: string;
}

function Wrap({ id, label, hint, error, children }: FieldProps & { id: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-semibold text-ink">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-msg`} className="mt-1.5 text-xs font-semibold text-danger">{error}</p>
      ) : hint ? (
        <p id={`${id}-msg`} className="mt-1.5 text-xs font-medium text-ink-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export function Input({ label, hint, error, className = "", ...props }: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <Wrap id={id} label={label} hint={hint} error={error}>
      <input id={id} aria-invalid={error ? true : undefined} aria-describedby={error || hint ? `${id}-msg` : undefined} {...props} className={`${control} h-12 ${className}`} />
    </Wrap>
  );
}

export function Textarea({ label, hint, error, className = "", ...props }: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <Wrap id={id} label={label} hint={hint} error={error}>
      <textarea id={id} rows={4} aria-invalid={error ? true : undefined} aria-describedby={error || hint ? `${id}-msg` : undefined} {...props} className={`${control} py-3 ${className}`} />
    </Wrap>
  );
}

export function Select({ label, hint, error, className = "", children, ...props }: FieldProps & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <Wrap id={id} label={label} hint={hint} error={error}>
      <div className="relative">
        <select id={id} aria-invalid={error ? true : undefined} aria-describedby={error || hint ? `${id}-msg` : undefined} {...props} className={`${control} h-12 appearance-none pr-10 ${className}`}>
          {children}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" strokeWidth={2} aria-hidden />
      </div>
    </Wrap>
  );
}

/** Raised tick box on an inset well; fills with the accent when checked. */
export function Checkbox({ label, className = "", ...props }: { label: ReactNode } & Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  return (
    <label className={`group flex cursor-pointer items-start gap-3 text-sm font-medium text-ink ${className}`}>
      <input type="checkbox" {...props} className="peer sr-only" />
      <span className="inset mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-transparent transition-colors peer-checked:bg-accent peer-checked:text-white peer-checked:shadow-raised-sm peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-[3px] peer-focus-visible:outline-accent">
        <Check className="h-4 w-4" strokeWidth={3} aria-hidden />
      </span>
      <span>{label}</span>
    </label>
  );
}

export function Radio({ label, className = "", ...props }: { label: ReactNode } & Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  return (
    <label className={`group flex cursor-pointer items-start gap-3 text-sm font-medium text-ink ${className}`}>
      <input type="radio" {...props} className="peer sr-only" />
      <span className="inset mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full after:h-2.5 after:w-2.5 after:scale-0 after:rounded-full after:bg-accent after:transition-transform peer-checked:after:scale-100 peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-[3px] peer-focus-visible:outline-accent" />
      <span>{label}</span>
    </label>
  );
}

/** Raised knob sliding on an inset track; the track turns accent when on. */
export function Switch({ label, className = "", ...props }: { label: ReactNode } & Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  return (
    <label className={`flex cursor-pointer items-center gap-3 text-sm font-medium text-ink ${className}`}>
      <input type="checkbox" role="switch" {...props} className="peer sr-only" />
      <span className="inset relative h-7 w-12 shrink-0 rounded-full transition-colors before:absolute before:left-1 before:top-1 before:h-5 before:w-5 before:rounded-full before:bg-bg before:shadow-raised-sm before:transition-transform peer-checked:bg-accent peer-checked:before:translate-x-5 peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-[3px] peer-focus-visible:outline-accent" />
      <span>{label}</span>
    </label>
  );
}
