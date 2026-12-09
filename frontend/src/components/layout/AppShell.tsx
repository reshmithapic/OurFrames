"use client";

import { useEffect } from "react";
import type { ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/hooks/useAuth";

/** Pages that only organizers (people with an account) can use. Guests who joined through a link just see their event. */
const ORGANIZER_ONLY = ["/dashboard", "/trips/new"];

/** Wraps every signed-in page: one header (logo, user pill, sign out) and a centered content column. */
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
      <div className="flex flex-1 items-center justify-center">
        <Spinner className="h-6 w-6" />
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
      <header className="mx-auto flex w-full max-w-[1120px] items-center justify-between gap-3 px-6 pt-6">
        <Logo href={user.is_guest ? null : "/dashboard"} />
        {user.is_guest ? null : (
          <div className="flex items-center gap-3">
            <span className="raised-sm flex items-center gap-2 rounded-full py-1.5 pl-1.5 pr-4 text-sm font-bold text-ink">
              <Avatar name={user.name} size="h-8 w-8" />
              <span className="hidden sm:inline">{user.name}</span>
            </span>
            <Button variant="secondary" onClick={onLogout} aria-label="Sign out">
              <LogOut className="h-4 w-4" strokeWidth={2} aria-hidden />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </div>
        )}
      </header>
      <main className="mx-auto w-full max-w-[1120px] flex-1 px-6 py-8">{children}</main>
    </div>
  );
}
