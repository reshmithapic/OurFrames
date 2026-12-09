import { Loader2 } from "lucide-react";
import type { ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md";

const base =
  "inline-flex items-center justify-center gap-2 rounded-full font-bold text-sm leading-none whitespace-nowrap transition-[box-shadow,background-color,color,transform] duration-200 cursor-pointer disabled:cursor-not-allowed aria-disabled:cursor-not-allowed";

const sizes: Record<ButtonSize, string> = { sm: "min-h-10 px-4", md: "min-h-11 px-5" };

const variants: Record<ButtonVariant, string> = {
  primary:
    "bg-accent text-white shadow-raised-sm hover:bg-accent-hover active:shadow-pressed-accent disabled:bg-bg-inset disabled:text-ink-disabled disabled:shadow-pressed aria-disabled:bg-bg-inset aria-disabled:text-ink-disabled aria-disabled:shadow-pressed",
  secondary:
    "bg-bg text-ink shadow-raised-sm hover:text-accent active:shadow-pressed disabled:bg-bg-inset disabled:text-ink-disabled disabled:shadow-pressed disabled:hover:text-ink-disabled aria-disabled:bg-bg-inset aria-disabled:text-ink-disabled aria-disabled:shadow-pressed",
  ghost: "bg-transparent text-ink-muted hover:text-accent active:shadow-pressed disabled:text-ink-disabled",
  danger:
    "bg-danger text-white shadow-raised-sm hover:brightness-90 active:shadow-pressed-accent disabled:bg-bg-inset disabled:text-ink-disabled disabled:shadow-pressed",
};

/** Class string for things that must look like a button but are links (`<Link className={buttonClasses({ variant: "primary" })}>`). */
export function buttonClasses({ variant = "primary", size = "md", className = "" }: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {}) {
  return `${base} ${sizes[size]} ${variants[variant]} ${className}`;
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

export function Button({ variant = "primary", size = "md", loading = false, disabled, className = "", children, ...props }: ButtonProps) {
  return (
    <button {...props} disabled={disabled || loading} aria-busy={loading || undefined} className={buttonClasses({ variant, size, className })}>
      {loading && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} aria-hidden />}
      {children}
    </button>
  );
}
