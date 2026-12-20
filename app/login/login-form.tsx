"use client";

import * as React from "react";
import { ArrowLeft, Loader2, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";

const RESEND_COOLDOWN = 60;

async function post(url: string, body?: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data;
}

export function LoginForm({ next }: { next: string }) {
  const [step, setStep] = React.useState<"credentials" | "code">("credentials");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [code, setCode] = React.useState("");
  const [sentTo, setSentTo] = React.useState("");
  const [cooldown, setCooldown] = React.useState(0);
  const [error, setError] = React.useState<string | null>(null);
  const [info, setInfo] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState(false);

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  function backToCredentials(message?: string) {
    setStep("credentials");
    setCode("");
    setInfo(null);
    setError(message ?? null);
  }

  async function handleCredentials(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      const data = await post("/api/auth/login", { email, password });
      if (data.verify) {
        setPassword("");
        setSentTo(data.email ?? email);
        setStep("code");
        setCooldown(RESEND_COOLDOWN);
        setIsLoading(false);
        return;
      }
      window.location.href = next;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed");
      setIsLoading(false);
    }
  }

  async function handleCode(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setIsLoading(true);
    try {
      await post("/api/auth/verify", { code });
      window.location.href = next;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Verification failed";
      setCode("");
      setIsLoading(false);
      // Challenge expired / used up: start over from the password step.
      if (/sign in again/i.test(msg)) backToCredentials(msg);
      else setError(msg);
    }
  }

  async function handleResend() {
    setError(null);
    setInfo(null);
    try {
      await post("/api/auth/resend");
      setInfo("A new code was sent.");
      setCooldown(RESEND_COOLDOWN);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not resend the code";
      if (/sign in again/i.test(msg)) backToCredentials(msg);
      else setError(msg);
    }
  }

  const alert = error ? (
    <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
      {error}
    </p>
  ) : info ? (
    <p role="status" className="rounded-md bg-primary/10 px-3 py-2 text-xs text-primary">
      {info}
    </p>
  ) : null;

  if (step === "code") {
    const resendLabel = cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code";
    return (
      <form onSubmit={handleCode} className="space-y-4 rounded-xl border bg-card p-6 shadow-sm">
        <div className="flex items-start gap-3">
          <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
          <p className="text-sm text-muted-foreground">
            We sent a 6-digit code to <span className="font-medium text-foreground">{sentTo}</span>. Enter it below to
            finish signing in.
          </p>
        </div>
        <Field label="Verification code" htmlFor="code">
          <Input
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={6}
            placeholder="123456"
            className="text-center font-mono text-lg tracking-[0.5em]"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            required
            autoFocus
          />
        </Field>
        {alert}
        <Button type="submit" className="w-full" disabled={isLoading || code.length !== 6}>
          {isLoading ? <Loader2 className="animate-spin" /> : null}
          Verify and sign in
        </Button>
        <div className="flex items-center justify-between text-xs">
          <button
            type="button"
            className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
            onClick={() => backToCredentials()}
          >
            <ArrowLeft className="h-3 w-3" /> Use a different account
          </button>
          <button
            type="button"
            className="text-primary hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline"
            onClick={handleResend}
            disabled={cooldown > 0}
          >
            {resendLabel}
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={handleCredentials} className="space-y-4 rounded-xl border bg-card p-6 shadow-sm">
      <Field label="Email" htmlFor="email">
        <Input
          id="email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoFocus
        />
      </Field>
      <Field label="Password" htmlFor="password">
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </Field>
      {alert}
      <Button type="submit" className="w-full" disabled={isLoading}>
        {isLoading ? <Loader2 className="animate-spin" /> : null}
        Sign in
      </Button>
    </form>
  );
}
