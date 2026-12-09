"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PublicLoginLink } from "@/components/trips/PublicLoginLink";
import { AuthCard } from "@/components/layout/AuthCard";
import { Button } from "@/components/ui/Button";
import { ErrorNotice } from "@/components/ui/Card";
import { Input } from "@/components/ui/Field";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { afterAuthPath, useNextQuery } from "@/lib/redirect";

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const nextQuery = useNextQuery();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(email.trim(), password);
      router.replace(afterAuthPath());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't sign in. Please try again.");
      setBusy(false);
    }
  }

  return (
    <AuthCard title="Welcome back" subtitle="Organizers sign in to create events and upload photos.">
      <form onSubmit={onSubmit} className="space-y-4">
        <Input label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <Input label="Password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {error && <ErrorNotice message={error} />}
        <Button type="submit" loading={busy} className="w-full">
          Sign in
        </Button>
      </form>
      <p className="mt-5 text-center text-sm font-medium text-ink-muted">
        New here?{" "}
        <Link href={`/register${nextQuery}`} className="font-bold text-accent underline-offset-2 hover:underline">
          Create an account
        </Link>
      </p>
      <div className="mt-6">
        <PublicLoginLink />
      </div>
    </AuthCard>
  );
}
