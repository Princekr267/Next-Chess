"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Mail, MailCheck } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { ThemeCard, ThemeCardPage } from "@/components/themes/forms/ThemeCard";
import { FormAlert, FormHeader, TextField } from "@/components/ui/form-kit";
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
      toast.success("Request received", {
        description: "Check your inbox for a reset link.",
      });
    } catch {
      setError("Unable to send reset email. Please try again.");
      toast.error("Reset request failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <ThemeCardPage>
      <ThemeCard>
        <FormHeader icon={submitted ? MailCheck : Mail} title={submitted ? "Check your inbox" : "Forgot your password?"}>
          {submitted ? null : "Enter your email and we'll send you a reset link."}
        </FormHeader>

        {submitted ? (
          <div className="space-y-5">
            <FormAlert tone="ok">
              If <strong>{email}</strong> has an account, a reset link is on its way. Check your spam folder, or try again
              in a minute if it doesn&apos;t arrive.
            </FormAlert>
            <Link href="/sign-in" className="camp-btn camp-btn-yellow min-h-[50px] w-full">
              Back to sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {error && <FormAlert tone="bad">{error}</FormAlert>}
            <TextField
              id="forgot-email"
              type="email"
              label="Email address"
              icon={Mail}
              autoComplete="email"
              placeholder="tactician@nextchess.com"
              value={email}
              error={emailError}
              onChange={(e) => {
                setEmail(e.target.value);
                if (emailError) setEmailError(null);
              }}
            />
            <button type="submit" disabled={loading} className="camp-btn camp-btn-yellow min-h-[52px] w-full text-base">
              {loading ? "Sending link..." : "Send reset link"}
              {!loading && <ArrowRight className="h-[18px] w-[18px]" aria-hidden="true" />}
            </button>
            <p className="pt-2 text-center text-sm text-[var(--mk-ink-soft)]">
              Remembered it?{" "}
              <Link href="/sign-in" className="mk-link">
                Sign in
              </Link>
            </p>
          </form>
        )}
      </ThemeCard>
    </ThemeCardPage>
  );
}
