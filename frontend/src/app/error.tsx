"use client";

import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { Button, buttonClasses } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/Card";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 px-6 py-16">
      <Logo />
      <div className="w-full max-w-md">
        <EmptyState
          icon={<TriangleAlert className="h-7 w-7" strokeWidth={2} aria-hidden />}
          title="Something went wrong"
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <Button onClick={reset}>Try again</Button>
              <Link href="/" className={buttonClasses({ variant: "secondary" })}>Back to home</Link>
            </div>
          }
        >
          An unexpected error stopped this page from loading. Trying again usually fixes it.
        </EmptyState>
      </div>
    </main>
  );
}
