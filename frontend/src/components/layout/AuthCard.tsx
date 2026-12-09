"use client";

import { useEffect } from "react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Logo } from "@/components/layout/Logo";
import { Card } from "@/components/ui/Card";
import { useAuth } from "@/hooks/useAuth";
import { afterAuthPath } from "@/lib/redirect";

/** Centered raised card for sign-in / register. Already signed-in visitors go straight to where they were headed. */
export function AuthCard({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && user && !user.is_guest) router.replace(afterAuthPath());
  }, [loading, user, router]);

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 px-6 py-12">
      <Logo />
      <Card className="w-full max-w-sm">
        <h1 className="text-2xl font-extrabold tracking-tight text-ink">{title}</h1>
        <p className="mb-6 mt-1.5 text-sm font-medium text-ink-muted">{subtitle}</p>
        {children}
      </Card>
    </div>
  );
}
