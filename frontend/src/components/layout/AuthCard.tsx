"use client";

import { useEffect } from "react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Logo } from "@/components/layout/Logo";
import { useAuth } from "@/hooks/useAuth";
import { afterAuthPath } from "@/lib/redirect";

/** Centered card for sign-in / register. Already signed-in visitors go straight to where they were headed. */
export function AuthCard({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && user && !user.is_guest) router.replace(afterAuthPath());
  }, [loading, user, router]);

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 px-4 py-12">
      <Logo />
      <div className="relative w-full max-w-sm">
        {/* two tilted "photos" peeking out behind the card */}
        <div aria-hidden className="absolute inset-0 -rotate-3 rounded-3xl bg-brand-200/70" />
        <div aria-hidden className="absolute inset-0 rotate-2 rounded-3xl bg-sage-100" />
        <div className="relative rounded-3xl border border-stone-200/70 bg-white p-7 shadow-lift">
          <h1 className="font-display text-2xl font-semibold text-stone-900">{title}</h1>
          <p className="mb-6 mt-1 text-sm text-stone-600">{subtitle}</p>
          {children}
        </div>
      </div>
    </div>
  );
}
