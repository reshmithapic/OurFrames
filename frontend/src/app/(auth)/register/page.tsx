"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthCard } from "@/components/layout/AuthCard";
import { Button } from "@/components/ui/Button";
import { ErrorNotice } from "@/components/ui/Card";
import { Input } from "@/components/ui/Field";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { afterAuthPath, useNextQuery } from "@/lib/redirect";

export default function RegisterPage() {
  const { register } = useAuth();
  const router = useRouter();
  const nextQuery = useNextQuery();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (password.length < 8) return setError("Password must be at least 8 characters.");
    setBusy(true);
    try {
      await register(name.trim(), email.trim(), password);
      router.replace(afterAuthPath());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't create your account. Please try again.");
      setBusy(false);
    }
  }

  return (
    <AuthCard title="Create your account" subtitle="For organizers who upload photos. Friends joining through your link need no account.">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Input label="Your name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required />
        <Input label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <Input label="Password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} hint="At least 8 characters." required />
        {error && <ErrorNotice message={error} />}
        <Button type="submit" loading={busy} className="w-full">
          Create account
        </Button>
      </form>
      <p className="mt-5 text-center text-sm font-medium text-ink-muted">
        Already have an account?{" "}
        <Link href={`/login${nextQuery}`} className="font-bold text-accent underline-offset-2 hover:underline">
          Sign in
        </Link>
      </p>
    </AuthCard>
  );
}
