import Link from "next/link";
import { SearchX } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { buttonClasses } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/Card";

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 px-6 py-16">
      <Logo />
      <div className="w-full max-w-md">
        <EmptyState
          icon={<SearchX className="h-7 w-7" strokeWidth={2} aria-hidden />}
          title="Page not found"
          action={<Link href="/" className={buttonClasses({ variant: "primary" })}>Back to home</Link>}
        >
          This page doesn&apos;t exist, or the link has changed.
        </EmptyState>
      </div>
    </main>
  );
}
