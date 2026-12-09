"use client";

import { useEffect } from "react";
import type { ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, LogOut } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/hooks/useAuth";

/** Pages that only organizers (people with an account) can use. Guests who joined through a link just see their event. */
const ORGANIZER_ONLY = ["/dashboard", "/trips/new"];

/** Wraps every app page. Organizers sign in; people who join through an invite link are guests and need no account. */
export function AppShell({ children }: { children: ReactNode }) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const toast = useToast();
  const needsAccount = ORGANIZER_ONLY.includes(pathname);
  const blocked = !!user && user.is_guest && needsAccount;

  useEffect(() => {
    if (blocked) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [blocked, router, pathname]);

  if (loading || !user || blocked) {
    return (
      <div className="flex flex-1 items-center justify-center text-stone-500" role="status">
        <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
        <span className="sr-only">Loading…</span>
      </div>
    );
  }

  async function onLogout() {
    try {
      await logout();
      router.replace("/login");
    } catch {
      toast.error("Couldn't sign out. Please try again.");
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-stone-200/60 bg-cream-50/80 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between px-4">
          <Logo href={user.is_guest ? null : "/dashboard"} />
          {user.is_guest ? null : (
            <div className="flex items-center gap-2">
              <span className="hidden items-center gap-2 rounded-full bg-white/70 py-1 pl-1 pr-3 text-sm text-stone-700 shadow-sm sm:flex">
                <Avatar name={user.name} size="h-7 w-7" /> {user.name}
              </span>
              <Button variant="ghost" onClick={onLogout} aria-label="Sign out">
                <LogOut className="h-4 w-4" aria-hidden />
                <span className="hidden sm:inline">Sign out</span>
              </Button>
            </div>
          )}
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:py-10">{children}</main>
    </div>
  );
}
