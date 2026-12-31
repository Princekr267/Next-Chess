"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { useToast } from "@/components/ui/toast";
import Link from "next/link";
import { ArrowRight, Check, Loader2, Mail, UserRound, UserRoundPlus, X } from "lucide-react";
import { PasswordStrengthMeter } from "@/components/ui/PasswordStrengthMeter";
import { ThemeCard, ThemeCardPage } from "@/components/themes/forms/ThemeCard";
import { FormAlert, FormDivider, FormHeader, PasswordField, TextField } from "@/components/ui/form-kit";
import {
  validateEmailField,
  validatePasswordField,
  validateRequiredText,
} from "@/lib/form-validation";
import { sanitizeNextPath } from "@/lib/online-room-rules";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type EmailCheckState = "idle" | "checking" | "available" | "taken" | "invalid";

function EmailStatusIcon({ state }: { state: EmailCheckState }) {
  if (state === "checking") {
    return <Loader2 className="mk-status animate-spin motion-reduce:animate-none" aria-hidden="true" />;
  }
  if (state === "available") return <Check className="mk-status" data-tone="ok" aria-hidden="true" />;
  if (state === "idle") return null;
  return <X className="mk-status" data-tone="bad" aria-hidden="true" />;
}

function SignUpContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawNext = searchParams.get("next");
  const nextPath = rawNext ? sanitizeNextPath(rawNext, "") : "";
  const toast = useToast();
  const { data: session, isPending: sessionLoading } = authClient.useSession();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string | null;
    email?: string | null;
    password?: string | null;
  }>({});
  const [loading, setLoading] = useState(false);

  // Live email uniqueness check state
  const [emailCheckState, setEmailCheckState] = useState<EmailCheckState>("idle");
  const [emailMessage, setEmailMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!sessionLoading && session?.user) {
      router.replace(nextPath || "/");
    }
  }, [sessionLoading, session?.user, router, nextPath]);

  useEffect(() => {
    const trimmed = email.trim();
    if (!trimmed) {
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      if (!EMAIL_PATTERN.test(trimmed)) {
        setEmailCheckState("invalid");
        setEmailMessage("Enter a valid email address.");
        return;
      }

      setEmailCheckState("checking");
      setEmailMessage("Checking email availability...");

      try {
        const res = await fetch(
          `/api/check-email-unique?email=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal },
        );
        const data = (await res.json()) as { available?: boolean; message?: string };
        if (controller.signal.aborted) return;
        // Out of checks or a server fault: say nothing, signing up checks it anyway.
        if (!res.ok) {
          setEmailCheckState("idle");
          setEmailMessage(null);
          return;
        }

        if (data.available) {
          setEmailCheckState("available");
          setEmailMessage(data.message || "Email is available.");
        } else {
          setEmailCheckState("taken");
          setEmailMessage(data.message || "This email is already registered.");
        }
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setEmailCheckState("idle");
        setEmailMessage(null);
      }
    }, 400);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [email]);

  if (sessionLoading || session?.user) {
    return (
      <ThemeCardPage>
        <p className="text-center text-sm font-bold text-[var(--ink-light)]">
          {session?.user ? "Already signed in. Redirecting..." : "Checking session..."}
        </p>
      </ThemeCardPage>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const nameErr = validateRequiredText(name, "Tactician name", 2);
    const emailErr =
      emailCheckState === "taken"
        ? "This email is already registered. Please sign in instead."
        : validateEmailField(email);
    const passwordErr = validatePasswordField(password, 8);

    if (nameErr || emailErr || passwordErr) {
      setFieldErrors({ name: nameErr, email: emailErr, password: passwordErr });
      return;
    }

    setFieldErrors({});
    setLoading(true);

    const { error } = await authClient.signUp.email({
      name,
      email: email.trim(),
      password,
      callbackURL: nextPath || "/profile",
    });

    setLoading(false);

    if (error) {
      const msg = error.message || "Something went wrong. Please try again.";
      setError(msg);
      toast.error("Sign up failed", { description: msg });
      return;
    }

    toast.success("Account created!", {
      description: nextPath
        ? "Returning you to your friend duel invite."
        : "Check your inbox for a verification link.",
    });
    router.push(nextPath || "/profile?checkEmail=1");
  }

  return (
    <ThemeCardPage>
      <ThemeCard>
        <FormHeader icon={UserRoundPlus} title="Join Next-Chess">
          Create an account to claim your name and earn a rating.
        </FormHeader>

        {error && (
          <div className="mb-5">
            <FormAlert tone="bad">{error}</FormAlert>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <TextField
            id="name"
            type="text"
            label="Player name"
            icon={UserRound}
            autoComplete="nickname"
            placeholder="How opponents will see you"
            value={name}
            error={fieldErrors.name}
            onChange={(e) => {
              setName(e.target.value);
              if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: null }));
            }}
          />
          <TextField
            id="email"
            type="email"
            label="Email address"
            icon={Mail}
            autoComplete="email"
            placeholder="player@nextchess.com"
            value={email}
            error={fieldErrors.email}
            invalid={emailCheckState === "taken"}
            onChange={(e) => {
              const next = e.target.value;
              setEmail(next);
              if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: null }));
              if (!next.trim()) {
                setEmailCheckState("idle");
                setEmailMessage(null);
              } else {
                setEmailCheckState("checking");
                setEmailMessage("Checking email availability...");
              }
            }}
            trailing={<EmailStatusIcon state={emailCheckState} />}
            hint={
              emailMessage && (
                <p className="mt-1.5 text-[0.82rem] font-semibold text-[var(--mk-ink-soft)]" role="status">
                  {emailMessage}
                </p>
              )
            }
          />
          <PasswordField
            id="password"
            label="Password (min. 8 characters)"
            autoComplete="new-password"
            placeholder="Choose a password"
            value={password}
            error={fieldErrors.password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: null }));
            }}
          />
          {password.length > 0 && <PasswordStrengthMeter password={password} />}

          <button
            type="submit"
            disabled={loading || emailCheckState === "taken"}
            className="camp-btn camp-btn-yellow mt-2 min-h-[52px] w-full text-base"
          >
            {loading ? "Creating account..." : "Create account"}
            {!loading && <ArrowRight className="h-[18px] w-[18px]" aria-hidden="true" />}
          </button>
        </form>

        <FormDivider>or</FormDivider>

        <GoogleSignInButton callbackURL={nextPath || "/profile"} onError={setError} />

        <p className="mt-5 text-center text-sm text-[var(--mk-ink-soft)]">
          Already registered?{" "}
          <Link
            href={nextPath ? `/sign-in?next=${encodeURIComponent(nextPath)}` : "/sign-in"}
            className="mk-link"
          >
            Sign in instead
          </Link>
        </p>
      </ThemeCard>
    </ThemeCardPage>
  );
}

export default function SignUpPage() {
  return (
    <Suspense fallback={<ThemeCardPage><p className="text-center text-sm font-bold text-[var(--ink-light)]">Loading...</p></ThemeCardPage>}>
      <SignUpContent />
    </Suspense>
  );
}
