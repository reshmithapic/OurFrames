"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { ShieldCheck, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/hooks/useAuth";
import { ApiError } from "@/lib/api";
import { authService } from "@/services/auth";

/**
 * What a person does after opening an invite link: give name, email and phone, verify the phone with a code,
 * then join. The face scan and their photos come next, on the event page.
 *
 * There is no SMS service yet, so the code is fixed (123456) and shown on screen.
 */
export function JoinSteps({
  alreadyMember,
  onJoin,
  joining,
  joinError,
}: {
  alreadyMember: boolean;
  onJoin: () => void;
  joining: boolean;
  joinError: string | null;
}) {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const verified = user?.phone_verified ?? false;
  const [step, setStep] = useState<"details" | "otp">("details");
  const [editing, setEditing] = useState(false); // true once "Open event" has been pressed: show the form first
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("123456"); // demo OTP, no SMS provider yet
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const submitDetails = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      // A guest who is already in this event is someone else using the same browser: start them fresh,
      // so the previous person's face scan and photos are not shown. Organizers (real accounts) keep theirs.
      if (alreadyMember && user?.is_guest) await authService.logout();
      setUser(await authService.updateProfile({ name, email, phone }));
      await authService.sendOtp();
      toast.success("Verification code sent (demo code: 123456).");
      setStep("otp");
    });
  };

  const submitCode = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      setUser(await authService.verifyOtp(code));
      onJoin();
    });
  };

  if ((alreadyMember || verified) && !editing) {
    return (
      <div className="space-y-3">
        <p className="flex items-center justify-center gap-1.5 text-sm text-emerald-700">
          <ShieldCheck className="h-4 w-4" aria-hidden /> {alreadyMember ? "You're already in." : "Almost there."}
        </p>
        <p className="text-sm text-stone-600">Next you&apos;ll scan your face and see every photo you appear in.</p>
        {joinError && (
          <p role="alert" className="text-sm text-red-700">
            {joinError}
          </p>
        )}
        <Button className="w-full" onClick={() => setEditing(true)} loading={joining}>
          {alreadyMember ? "Open event" : "Continue"}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4 text-left">
      {step === "details" ? (
        <form onSubmit={submitDetails} className="space-y-3">
          <p className="text-center text-sm text-stone-600">Tell us who you are so we can find your photos.</p>
          <Input label="Your name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} autoComplete="name" />
          <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          <Input label="Phone number" type="tel" inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))} required minLength={10} maxLength={10} pattern="[0-9]{10}" title="Enter a 10-digit phone number" autoComplete="tel-national" hint="10 digits, e.g. 9876543210" />
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <Button type="submit" className="w-full" loading={busy}>
            <Smartphone className="h-4 w-4" aria-hidden /> Send verification code
          </Button>
        </form>
      ) : (
        <form onSubmit={submitCode} className="space-y-3">
          <p className="text-center text-sm text-stone-600">Enter the 6-digit code for {phone}.</p>
          <p className="rounded-xl bg-brand-50 px-3 py-2 text-center text-sm text-brand-800">
            No SMS is sent in demo mode. Your code is <strong className="font-mono text-base tracking-widest">123456</strong>
          </p>
          <Input label="Verification code" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} required maxLength={6} autoFocus autoComplete="one-time-code" />
          {(error || joinError) && <p role="alert" className="text-sm text-red-700">{error ?? joinError}</p>}
          <Button type="submit" className="w-full" loading={busy || joining}>
            Verify and continue
          </Button>
          <button type="button" onClick={() => { setStep("details"); setError(null); }} className="block w-full text-center text-sm text-stone-500 underline">
            Change phone number
          </button>
        </form>
      )}
    </div>
  );
}
