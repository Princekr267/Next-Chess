"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { authClient } from "@/lib/auth-client";
import { useToast } from "@/components/ui/toast";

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

  return (
    <div className="min-h-[calc(100vh-120px)] flex items-center justify-center px-4 py-12">
      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 350, damping: 25 }}
        className="w-full max-w-md camp-card-canvas p-7 sm:p-9 relative text-center"
      >
        <div className="absolute -top-5 left-1/2 -translate-x-1/2">
          <span className="camp-badge camp-badge-yellow shadow-[3px_3px_0px_#000000] text-xs px-4 py-1">
            ✉️ EMAIL VERIFICATION
          </span>
        </div>

        <div className="mt-2 mb-6">
          <div
            className="w-14 h-14 rounded-2xl bg-amber-200 flex items-center justify-center mx-auto mb-3 text-2xl font-black"
            style={{
              boxShadow:
                "4px 4px 10px rgba(28,18,6,0.4), inset -3px -3px 7px rgba(28,18,6,0.25), inset 3px 3px 7px rgba(255,215,140,0.5)",
            }}
          >
            {status === "verified" ? "✓" : "♟"}
          </div>

          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-gray-950">
            {status === "verified" ? "Email Verified!" : "Confirm Your Email"}
          </h1>
          <p className="text-gray-600 text-xs sm:text-sm font-medium mt-1">
            {status === "verified"
              ? "Your Next-Chess email address has been verified."
              : "Click the button below to finish verifying your email address."}
          </p>
        </div>

        {!token ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl border-2 border-red-500 bg-red-100/90 text-red-900 text-xs sm:text-sm font-bold">
              Verification token is missing. Please request a new verification email from your profile.
            </div>
            <Link
              href="/profile"
              className="camp-btn camp-btn-yellow w-full py-3 text-sm font-black block text-center"
            >
              Go to Profile
            </Link>
          </div>
        ) : status === "verified" ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl border-2 border-emerald-500 bg-emerald-100/90 text-emerald-950 text-xs sm:text-sm font-bold">
              You&apos;re all set! Your account now shows as verified.
            </div>
            <Link
              href={callbackURL}
              className="camp-btn camp-btn-teal w-full py-3 text-sm font-black block text-center"
            >
              Continue to Next-Chess ➔
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {status === "error" && errorMessage && (
              <div className="p-3 rounded-xl border-2 border-red-500 bg-red-100/90 text-red-900 text-xs font-bold">
                ⚠️ {errorMessage}
              </div>
            )}

            <button
              type="button"
              onClick={handleConfirmVerify}
              disabled={status === "verifying"}
              className="camp-btn camp-btn-yellow w-full py-3.5 text-base font-black tracking-wide"
            >
              {status === "verifying" ? "Verifying Email..." : "Verify Email Address"}
            </button>

            {status === "error" && (
              <Link
                href="/profile"
                className="camp-btn camp-btn-white w-full py-2.5 text-xs font-bold text-gray-800 block text-center"
              >
                Request New Verification Link
              </Link>
            )}
          </div>
        )}
      </motion.div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="p-12 text-center text-amber-300 text-sm font-black uppercase tracking-wider">
          Loading Verification...
        </div>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
