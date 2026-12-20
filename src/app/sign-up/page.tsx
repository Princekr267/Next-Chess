"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { useToast } from "@/components/ui/toast";
import Link from "next/link";
import { Check, Loader2, X } from "lucide-react";
import { evaluatePasswordStrength, type PasswordStrengthLabel } from "@/lib/password-strength";
import { FieldError } from "@/components/ui/field-error";
import {
  validateEmailField,
  validatePasswordField,
  validateRequiredText,
} from "@/lib/form-validation";
import { sanitizeNextPath } from "@/lib/online-room-rules";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const STRENGTH_COLORS: Record<
  PasswordStrengthLabel,
  { bar: string; text: string }
> = {
  Empty: { bar: "bg-gray-200", text: "text-gray-500" },
  "Very Weak": { bar: "bg-rose-500", text: "text-rose-600" },
  Weak: { bar: "bg-amber-500", text: "text-amber-700" },
  Strong: { bar: "bg-emerald-500", text: "text-emerald-700" },
};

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
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string | null;
    email?: string | null;
    password?: string | null;
  }>({});
  const [loading, setLoading] = useState(false);

  // Live email uniqueness check state
  const [emailCheckState, setEmailCheckState] = useState<
    "idle" | "checking" | "available" | "taken" | "invalid"
  >("idle");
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

  const strength = evaluatePasswordStrength(password);
  const strengthStyle = STRENGTH_COLORS[strength.label];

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
    <div className="min-h-[calc(100vh-120px)] flex items-center justify-center px-4 py-12">
      <div className="hearth-auth-card w-full max-w-md camp-card-canvas p-7 sm:p-9 relative animate-in fade-in zoom-in-95 duration-200">
        {/* Floating Badge */}
        <div className="absolute -top-5 left-1/2 -translate-x-1/2">
          <span className="camp-badge camp-badge-teal shadow-[3px_3px_0px_#000000] text-xs px-4 py-1 text-white">
            ★ NEW TACTICIAN
          </span>
        </div>

        {/* Header */}
        <div className="text-center mt-2 mb-7">
          <div className="w-14 h-14 rounded-2xl bg-emerald-200 flex items-center justify-center mx-auto mb-3 text-2xl font-black"
            style={{ boxShadow: "4px 4px 10px rgba(28,18,6,0.4), inset -3px -3px 7px rgba(28,18,6,0.25), inset 3px 3px 7px rgba(200,240,220,0.5)" }}
          >
            ⚔️
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-gray-950">
            Join Next-Chess
          </h1>
          <p className="text-gray-600 text-xs sm:text-sm font-medium mt-1">
            Create your account to claim your tag & climb match ratings
          </p>
        </div>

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
              htmlFor="name"
              className="block text-xs font-extrabold uppercase tracking-wider text-gray-800 mb-1.5"
            >
              Tactician Name
            </label>
            <input
              id="name"
              type="text"
              placeholder="Grandmaster Bobby"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: null }));
              }}
              aria-invalid={!!fieldErrors.name}
              className={`w-full px-4 py-3 rounded-2xl bg-white/80 text-gray-900 font-semibold placeholder:text-gray-400 text-sm focus:outline-none focus:ring-2 transition-all ${
                fieldErrors.name ? "ring-2 ring-rose-400" : "focus:ring-emerald-400/50"
              }`}
              style={{ boxShadow: "inset 3px 3px 8px rgba(28,18,6,0.2), inset -3px -3px 8px rgba(255,220,160,0.6)" }}
            />
            <FieldError message={fieldErrors.name} />
          </div>

          <div>
            <label
              htmlFor="email"
              className="block text-xs font-extrabold uppercase tracking-wider text-gray-800 mb-1.5"
            >
              Email Address
            </label>
            <div className="relative">
              <input
                id="email"
                type="email"
                placeholder="player@nextchess.com"
                value={email}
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
                aria-invalid={!!fieldErrors.email || emailCheckState === "taken"}
                className={`w-full px-4 py-3 rounded-2xl bg-white/80 text-gray-900 font-semibold placeholder:text-gray-400 text-sm focus:outline-none focus:ring-2 transition-all pr-10 ${
                  fieldErrors.email || emailCheckState === "taken"
                    ? "ring-2 ring-rose-400"
                    : "focus:ring-emerald-400/50"
                }`}
                style={{ boxShadow: "inset 3px 3px 8px rgba(28,18,6,0.2), inset -3px -3px 8px rgba(255,220,160,0.6)" }}
              />
              {emailCheckState === "checking" && (
                <Loader2 className="w-4 h-4 animate-spin text-gray-500 absolute right-3.5 top-1/2 -translate-y-1/2" />
              )}
              {emailCheckState === "available" && (
                <Check className="w-4 h-4 text-emerald-600 absolute right-3.5 top-1/2 -translate-y-1/2" />
              )}
              {(emailCheckState === "taken" || emailCheckState === "invalid") && (
                <X className="w-4 h-4 text-rose-600 absolute right-3.5 top-1/2 -translate-y-1/2" />
              )}
            </div>
            {fieldErrors.email ? (
              <FieldError message={fieldErrors.email} />
            ) : (
              emailMessage && (
                <p
                  className={`text-xs font-bold mt-1.5 ${
                    emailCheckState === "available"
                      ? "text-emerald-700"
                      : emailCheckState === "taken" || emailCheckState === "invalid"
                        ? "text-rose-600"
                        : "text-gray-500"
                  }`}
                >
                  {emailMessage}
                </p>
              )
            )}
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-xs font-extrabold uppercase tracking-wider text-gray-800 mb-1.5"
            >
              Password (min. 8 characters)
            </label>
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
                  fieldErrors.password ? "ring-2 ring-rose-400" : "focus:ring-emerald-400/50"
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

            {password.length > 0 && (
              <div className="mt-2.5 space-y-2">
                <div className="flex items-center justify-between text-xs font-extrabold">
                  <span className="text-gray-600">Password Strength</span>
                  <span className={strengthStyle.text}>{strength.label}</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[1, 2, 3].map((segment) => (
                    <div
                      key={segment}
                      className={`h-1.5 rounded-full transition-colors duration-200 ${
                        strength.segments >= segment ? strengthStyle.bar : "bg-amber-950/15"
                      }`}
                    />
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] font-semibold">
                  {[
                    { ok: strength.checks.minLength, label: "8+ characters" },
                    { ok: strength.checks.hasLowercase, label: "Lowercase (a-z)" },
                    { ok: strength.checks.hasUppercase, label: "Uppercase (A-Z)" },
                    { ok: strength.checks.hasNumber, label: "Number (0-9)" },
                    { ok: strength.checks.hasSpecial, label: "Symbol (!@#$)" },
                  ].map((item) => (
                    <span
                      key={item.label}
                      className={`flex items-center gap-1 ${
                        item.ok ? "text-emerald-700" : "text-gray-500"
                      }`}
                    >
                      <span>{item.ok ? "✓" : "○"}</span>
                      <span>{item.label}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={loading || emailCheckState === "taken"}
            className="camp-btn camp-btn-teal w-full py-3.5 mt-2 text-base font-black tracking-wide flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {loading ? (
              <span>Enrolling into Base...</span>
            ) : (
              <>
                <span>Create Basecamp Account</span>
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
            ALREADY REGISTERED?
          </span>
        </div>

        {/* Sign In Link */}
        <Link
          href={nextPath ? `/sign-in?next=${encodeURIComponent(nextPath)}` : "/sign-in"}
          className="camp-btn camp-btn-white w-full py-2.5 text-xs font-bold text-gray-800 block text-center mb-4"
        >
          Sign In to Existing Account
        </Link>
      </div>
    </div>
  );
}

export default function SignUpPage() {
  return (
    <Suspense fallback={<div className="min-h-[calc(100vh-120px)] flex items-center justify-center text-xs font-black uppercase tracking-wider text-amber-300">Loading...</div>}>
      <SignUpContent />
    </Suspense>
  );
}