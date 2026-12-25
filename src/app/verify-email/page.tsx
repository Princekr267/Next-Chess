"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Mail, MailCheck } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { useToast } from "@/components/ui/toast";
import { ThemeCard, ThemeCardPage } from "@/components/themes/forms/ThemeCard";
import { FormAlert, FormHeader } from "@/components/ui/form-kit";

function sanitizeCallbackUrl(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/profile";
  }
  return raw;
}

function VerifyEmailContent() {
  const toast = useToast();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const callbackURL = sanitizeCallbackUrl(searchParams.get("callbackURL"));

  const [status, setStatus] = useState<"idle" | "verifying" | "verified" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Verification only runs when the user explicitly clicks the button,
  // never automatically on page load / email link-scanner preview.
  async function handleConfirmVerify() {
    if (!token || status === "verifying" || status === "verified") return;

    setStatus("verifying");
    setErrorMessage(null);

    try {
      const { error } = await authClient.verifyEmail({
        query: { token },
      });

      if (error) {
        const msg = error.message || "This verification link is invalid or has expired.";
        setStatus("error");
        setErrorMessage(msg);
        toast.error("Verification failed", { description: msg });
        return;
      }

      setStatus("verified");
      toast.success("Email verified!", {
        description: "Your Next-Chess account is now verified.",
      });
    } catch {
      setStatus("error");
      setErrorMessage("Could not verify your email. Please request a new link.");
      toast.error("Verification failed");
    }
  }

  const verified = status === "verified";
  return (
    <ThemeCardPage>
      <ThemeCard>
        <FormHeader icon={verified ? MailCheck : Mail} title={verified ? "Email verified" : "Confirm your email"}>
          {!token || verified ? null : "One click finishes verifying your address."}
        </FormHeader>

        {!token ? (
          <div className="space-y-5">
            <FormAlert tone="bad">
              Verification token is missing. Please request a new verification email from your profile.
            </FormAlert>
            <Link href="/profile" className="camp-btn camp-btn-yellow min-h-[50px] w-full">
              Go to profile
            </Link>
          </div>
        ) : verified ? (
          <div className="space-y-5">
            <FormAlert tone="ok">You&apos;re all set! Your account now shows as verified.</FormAlert>
            <Link href={callbackURL} className="camp-btn camp-btn-yellow min-h-[50px] w-full">
              Continue to Next-Chess
              <ArrowRight className="h-[18px] w-[18px]" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {status === "error" && errorMessage && <FormAlert tone="bad">{errorMessage}</FormAlert>}
            <button
              type="button"
              onClick={handleConfirmVerify}
              disabled={status === "verifying"}
              className="camp-btn camp-btn-yellow min-h-[52px] w-full text-base"
            >
              {status === "verifying" ? "Verifying..." : "Verify email address"}
            </button>
            {status === "error" && (
              <Link href="/profile" className="camp-btn camp-btn-white min-h-[46px] w-full text-sm">
                Request a new link
              </Link>
            )}
          </div>
        )}
      </ThemeCard>
    </ThemeCardPage>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<ThemeCardPage><p className="text-center text-sm font-bold text-[var(--ink-light)]">Loading...</p></ThemeCardPage>}>
      <VerifyEmailContent />
    </Suspense>
  );
}
