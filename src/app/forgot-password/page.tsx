"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { useToast } from "@/components/ui/toast";
import { FieldError } from "@/components/ui/field-error";
import { validateEmailField } from "@/lib/form-validation";

export default function ForgotPasswordPage() {
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const validationErr = validateEmailField(email);
    if (validationErr) {
      setEmailError(validationErr);
      return;
    }

    setEmailError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });

      const data = (await res.json().catch(() => ({}))) as { error?: string };

      if (!res.ok) {
        const msg = data.error || "Unable to send reset email. Please try again.";
        setError(msg);
        toast.error("Reset request failed", { description: msg });
        return;
      }

      setSubmitted(true);
      toast.success("Reset link sent!", {
        description: "Check your inbox for instructions.",
      });
    } catch {
      setError("Unable to send reset email. Please try again.");
      toast.error("Reset request failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-[calc(100vh-120px)] flex items-center justify-center px-4 py-12">
      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 350, damping: 25 }}
        className="w-full max-w-md camp-card-canvas p-7 sm:p-9 relative"
      >
        <div className="absolute -top-5 left-1/2 -translate-x-1/2">
          <span className="camp-badge camp-badge-yellow shadow-[3px_3px_0px_#000000] text-xs px-4 py-1">
            🔐 ACCOUNT RECOVERY
          </span>
        </div>

        <div className="text-center mt-2 mb-7">
          <div
            className="w-14 h-14 rounded-2xl bg-amber-200 flex items-center justify-center mx-auto mb-3 text-2xl font-black"
            style={{
              boxShadow:
                "4px 4px 10px rgba(28,18,6,0.4), inset -3px -3px 7px rgba(28,18,6,0.25), inset 3px 3px 7px rgba(255,215,140,0.5)",
            }}
          >
            ✉️
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-gray-950">
            Forgot Password
          </h1>
          <p className="text-gray-600 text-xs sm:text-sm font-medium mt-1">
            Enter your email and we&apos;ll send you a reset link
          </p>
        </div>

        {error && (
          <div className="mb-5 p-3 rounded-xl border-2 border-red-500 bg-red-100/90 text-red-900 text-xs font-bold flex items-center gap-2 shadow-[2px_2px_0px_#ef4444]">
            <span className="text-base">⚠️</span>
            <span>{error}</span>
          </div>
        )}

        {submitted ? (
          <div className="space-y-5 text-center">
            <div className="p-4 rounded-xl border-2 border-emerald-500 bg-emerald-100/90 text-emerald-950 text-xs sm:text-sm font-bold leading-relaxed">
              A password reset link has been sent to <strong>{email}</strong>. Check your inbox (and spam folder).
            </div>
            <Link
              href="/sign-in"
              className="camp-btn camp-btn-yellow w-full py-3 text-sm font-black block text-center"
            >
              Back to Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label
                htmlFor="forgot-email"
                className="block text-xs font-extrabold uppercase tracking-wider text-gray-800 mb-1.5"
              >
                Email Address
              </label>
              <input
                id="forgot-email"
                type="email"
                placeholder="tactician@nextchess.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (emailError) setEmailError(null);
                }}
                aria-invalid={!!emailError}
                className={`w-full px-4 py-3 rounded-2xl bg-white/80 text-gray-900 font-semibold placeholder:text-gray-400 text-sm focus:outline-none focus:ring-2 transition-all ${
                  emailError ? "ring-2 ring-rose-400" : "focus:ring-amber-400/50"
                }`}
                style={{
                  boxShadow:
                    "inset 3px 3px 8px rgba(28,18,6,0.2), inset -3px -3px 8px rgba(255,220,160,0.6)",
                }}
              />
              <FieldError message={emailError} />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="camp-btn camp-btn-yellow w-full py-3.5 text-base font-black tracking-wide flex items-center justify-center gap-2"
            >
              {loading ? "Sending Reset Link..." : "Send Reset Link ➔"}
            </button>

            <div className="text-center pt-2 text-xs font-semibold text-gray-600">
              Remembered your password?{" "}
              <Link
                href="/sign-in"
                className="text-amber-600 hover:text-amber-700 font-black underline underline-offset-4 decoration-2"
              >
                Sign In
              </Link>
            </div>
          </form>
        )}
      </motion.div>
    </div>
  );
}
