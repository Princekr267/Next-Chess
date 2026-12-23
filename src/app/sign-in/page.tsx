"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { useToast } from "@/components/ui/toast";
import { FieldError } from "@/components/ui/field-error";
import { validateEmailField, validatePasswordField } from "@/lib/form-validation";
import { sanitizeNextPath } from "@/lib/online-room-rules";
import Link from "next/link";

function SignInContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeNextPath(searchParams.get("next"), "/");
  const toast = useToast();
  const { data: session, isPending: sessionLoading } = authClient.useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
      <div className="min-h-[calc(100vh-120px)] flex items-center justify-center px-4 py-12">
        <div className="text-center text-amber-300 text-xs font-black uppercase tracking-wider">
          {session?.user ? "Already signed in. Redirecting..." : "Checking session..."}
        </div>
      </div>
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

    const { error } = await authClient.signIn.email({
      email: email.trim(),
      password,
    });

    setLoading(false);

    if (error) {
      const msg = error.message || "Invalid email or password. Please try again.";
      setError(msg);
      toast.error("Sign in failed", { description: msg });
      return;
    }

    toast.success("Signed in!", { description: "Welcome back to Next-Chess." });
    router.push(nextPath);
  }

  return (
    <div className="min-h-[calc(100vh-120px)] flex items-center justify-center px-4 py-12">
      <div className="hearth-auth-card w-full max-w-md camp-card-canvas p-7 sm:p-9 relative animate-in fade-in zoom-in-95 duration-200">
        {/* Playful Floating Badge */}
        <div className="absolute -top-5 left-1/2 -translate-x-1/2">
          <span className="camp-badge camp-badge-yellow shadow-[3px_3px_0px_#000000] text-xs px-4 py-1">
            ♟ BASE ACCESS
          </span>
        </div>

        {/* Header */}
        <div className="text-center mt-2 mb-7">
          <div className="w-14 h-14 rounded-2xl bg-amber-200 flex items-center justify-center mx-auto mb-3 text-2xl font-black"
            style={{ boxShadow: "4px 4px 10px rgba(28,18,6,0.4), inset -3px -3px 7px rgba(28,18,6,0.25), inset 3px 3px 7px rgba(255,215,140,0.5)" }}
          >
            👑
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-gray-950">
            Welcome to Next-Chess
          </h1>
          <p className="text-gray-600 text-xs sm:text-sm font-medium mt-1">
            Sign in to track your tactical match ratings & history
          </p>
        </div>

        {/* Reset Success Alert */}
        {resetNotice && (
          <div className="mb-5 p-3 rounded-xl border-2 border-emerald-500 bg-emerald-100/90 text-emerald-900 text-xs font-bold flex items-center gap-2 shadow-[2px_2px_0px_#10b981] clay-fade-in motion-reduce:animate-none">
            <span className="text-base">✓</span>
            <span>Password updated! Sign in with your new password.</span>
          </div>
        )}

        {/* Error Alert */}
        {error && (
          <div className="mb-5 p-3 rounded-xl border-2 border-red-500 bg-red-100/90 text-red-900 text-xs font-bold flex items-center gap-2 shadow-[2px_2px_0px_#ef4444] clay-fade-in motion-reduce:animate-none">
            <span className="text-base">⚠️</span>
            <span>{error}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label
              htmlFor="email"
              className="block text-xs font-extrabold uppercase tracking-wider text-gray-800 mb-1.5"
            >
              Email Address
            </label>
            <input
              id="email"
              type="email"
              placeholder="tactician@nextchess.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: null }));
              }}
              aria-invalid={!!fieldErrors.email}
              className={`w-full px-4 py-3 rounded-2xl bg-white/80 text-gray-900 font-semibold placeholder:text-gray-400 text-sm focus:outline-none focus:ring-2 transition-all ${
                fieldErrors.email ? "ring-2 ring-rose-400" : "focus:ring-amber-400/50"
              }`}
              style={{ boxShadow: "inset 3px 3px 8px rgba(28,18,6,0.2), inset -3px -3px 8px rgba(255,220,160,0.6)" }}
            />
            <FieldError message={fieldErrors.email} />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="password"
                className="block text-xs font-extrabold uppercase tracking-wider text-gray-800"
              >
                Password
              </label>
              <Link
                href="/forgot-password"
                className="text-xs font-extrabold text-amber-700 hover:text-amber-900 underline underline-offset-2"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                placeholder="••••••••"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: null }));
                }}
                aria-invalid={!!fieldErrors.password}
                className={`w-full px-4 py-3 rounded-2xl bg-white/80 text-gray-900 font-semibold placeholder:text-gray-400 text-sm focus:outline-none focus:ring-2 transition-all pr-12 ${
                  fieldErrors.password ? "ring-2 ring-rose-400" : "focus:ring-amber-400/50"
                }`}
                style={{ boxShadow: "inset 3px 3px 8px rgba(28,18,6,0.2), inset -3px -3px 8px rgba(255,220,160,0.6)" }}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-900 font-bold text-xs p-1"
                tabIndex={-1}
              >
                {showPassword ? "HIDE" : "SHOW"}
              </button>
            </div>
            <FieldError message={fieldErrors.password} />
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={loading}
            className="camp-btn camp-btn-yellow w-full py-3.5 mt-2 text-base font-black tracking-wide flex items-center justify-center gap-2"
          >
            {loading ? (
              <span>Entering Base...</span>
            ) : (
              <>
                <span>Sign In to Base</span>
                <span className="text-lg">➔</span>
              </>
            )}
          </button>
        </form>

        {/* Divider */}
        <div className="relative my-6 text-center">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t-2 border-gray-200" />
          </div>
          <span className="relative bg-[#fffdfa] px-3 text-[11px] font-black tracking-widest text-gray-400 uppercase">
            OR
          </span>
        </div>

        {/* Guest Alternative */}
        <Link
          href="/modes"
          className="camp-btn camp-btn-white w-full py-2.5 text-xs font-bold text-gray-800 block text-center mb-5"
        >
          Skip Sign In & Play as Guest
        </Link>

        {/* Footer Link */}
        <div className="text-center text-xs font-semibold text-gray-600">
          <span>Don&apos;t have a basecamp account? </span>
          <Link
            href={nextPath !== "/" ? `/sign-up?next=${encodeURIComponent(nextPath)}` : "/sign-up"}
            className="text-amber-600 hover:text-amber-700 font-black underline underline-offset-4 decoration-2"
          >
            Create Account
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function SignInPage() {
  return (
    <Suspense fallback={<div className="min-h-[calc(100vh-120px)] flex items-center justify-center text-xs font-black uppercase tracking-wider text-amber-300">Loading...</div>}>
      <SignInContent />
    </Suspense>
  );
}