"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { useToast } from "@/components/ui/toast";
import { ThemeCard, ThemeCardPage } from "@/components/themes/forms/ThemeCard";
import { FormAlert, FormDivider, FormHeader, PasswordField, TextField } from "@/components/ui/form-kit";
import { validateEmailField, validatePasswordField } from "@/lib/form-validation";
import { sanitizeNextPath } from "@/lib/online-room-rules";
import Link from "next/link";
import { ArrowRight, Crown, Mail } from "lucide-react";

function SignInContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeNextPath(searchParams.get("next"), "/");
  const toast = useToast();
  const { data: session, isPending: sessionLoading } = authClient.useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string | null; password?: string | null }>({});
  const resetNotice = searchParams.get("reset") === "1";
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!sessionLoading && session?.user) {
      router.replace(nextPath || "/");
    }
  }, [sessionLoading, session?.user, router, nextPath]);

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

    const emailErr = validateEmailField(email);
    const passwordErr = validatePasswordField(password, 1);
    if (emailErr || passwordErr) {
      setFieldErrors({ email: emailErr, password: passwordErr });
      return;
    }

    setFieldErrors({});
    setLoading(true);

    try {
      const { error } = await authClient.signIn.email({
        email: email.trim(),
        password,
      });

      if (error) {
        const msg = error.message || "Invalid email or password. Please try again.";
        setError(msg);
        toast.error("Sign in failed", { description: msg });
        return;
      }

      toast.success("Signed in!", { description: "Welcome back to Next-Chess." });
      router.push(nextPath);
    } catch {
      const msg = "Could not reach the server. Check your connection and try again.";
      setError(msg);
      toast.error("Sign in failed", { description: msg });
    } finally {
      setLoading(false);
    }
  }

  return (
    <ThemeCardPage>
      <ThemeCard>
        <FormHeader icon={Crown} title="Welcome to Next-Chess">
          Sign in to track your match ratings and history.
        </FormHeader>

        <div className="mb-5 space-y-3 empty:hidden">
          {resetNotice && <FormAlert tone="ok">Password updated! Sign in with your new password.</FormAlert>}
          {error && <FormAlert tone="bad">{error}</FormAlert>}
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <TextField
            id="email"
            type="email"
            label="Email address"
            icon={Mail}
            autoComplete="email"
            placeholder="tactician@nextchess.com"
            value={email}
            error={fieldErrors.email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: null }));
            }}
          />
          <PasswordField
            id="password"
            label="Password"
            autoComplete="current-password"
            value={password}
            error={fieldErrors.password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: null }));
            }}
            aside={
              <Link href="/forgot-password" className="mk-link text-[0.82rem]">
                Forgot password?
              </Link>
            }
          />
          <button type="submit" disabled={loading} className="camp-btn camp-btn-yellow mt-2 min-h-[52px] w-full text-base">
            {loading ? "Signing in..." : "Sign in"}
            {!loading && <ArrowRight className="h-[18px] w-[18px]" aria-hidden="true" />}
          </button>
        </form>

        <FormDivider>or</FormDivider>

        <div className="space-y-3">
          <GoogleSignInButton callbackURL={nextPath} onError={setError} />
          <Link href="/modes" className="camp-btn camp-btn-white min-h-[46px] w-full text-sm">
            Play as a guest
          </Link>
        </div>

        <p className="mt-5 text-center text-sm text-[var(--mk-ink-soft)]">
          New here?{" "}
          <Link
            href={nextPath !== "/" ? `/sign-up?next=${encodeURIComponent(nextPath)}` : "/sign-up"}
            className="mk-link"
          >
            Create an account
          </Link>
        </p>
      </ThemeCard>
    </ThemeCardPage>
  );
}

export default function SignInPage() {
  return (
    <Suspense fallback={<ThemeCardPage><p className="text-center text-sm font-bold text-[var(--ink-light)]">Loading...</p></ThemeCardPage>}>
      <SignInContent />
    </Suspense>
  );
}
