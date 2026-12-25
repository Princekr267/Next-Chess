"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { KeyRound } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { useToast } from "@/components/ui/toast";
import { ThemeCard, ThemeCardPage } from "@/components/themes/forms/ThemeCard";
import { FormAlert, FormHeader, PasswordField } from "@/components/ui/form-kit";
import { validateConfirmPassword, validatePasswordField } from "@/lib/form-validation";

function ResetPasswordContent() {
  const router = useRouter();
  const toast = useToast();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const tokenError = searchParams.get("error");

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    newPassword?: string | null;
    confirmPassword?: string | null;
  }>({});

  const isInvalidLink = tokenError === "INVALID_TOKEN" || !token;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const passwordErr = validatePasswordField(newPassword, 8);
    const confirmErr = validateConfirmPassword(newPassword, confirmPassword);
    if (passwordErr || confirmErr) {
      setFieldErrors({ newPassword: passwordErr, confirmPassword: confirmErr });
      return;
    }
    setFieldErrors({});
    if (!token) {
      setError("Reset token is missing. Please request a new link.");
      return;
    }

    setLoading(true);
    try {
      const { error: resetError } = await authClient.resetPassword({
        newPassword,
        token,
      });

      if (resetError) {
        const msg = resetError.message || "Reset link is invalid or expired.";
        setError(msg);
        toast.error("Password reset failed", { description: msg });
        setLoading(false);
        return;
      }

      toast.success("Password updated!", {
        description: "You can now sign in with your new password.",
      });
      router.push("/sign-in?reset=1");
    } catch {
      setError("Could not reset password. Please request a new link.");
      toast.error("Could not reset password");
      setLoading(false);
    }
  }

  return (
    <ThemeCardPage>
      <ThemeCard>
        <FormHeader icon={KeyRound} title="Reset your password">
          {isInvalidLink ? null : "Choose a new password for your Next-Chess account."}
        </FormHeader>

        {isInvalidLink ? (
          <div className="space-y-5">
            <FormAlert tone="bad">This password reset link is invalid or has expired.</FormAlert>
            <Link href="/forgot-password" className="camp-btn camp-btn-yellow min-h-[50px] w-full">
              Request a new link
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {error && <FormAlert tone="bad">{error}</FormAlert>}
            <PasswordField
              id="new-password"
              label="New password (min. 8 characters)"
              autoComplete="new-password"
              placeholder="Choose a password"
              value={newPassword}
              error={fieldErrors.newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                if (fieldErrors.newPassword) setFieldErrors((prev) => ({ ...prev, newPassword: null }));
              }}
            />
            <PasswordField
              id="confirm-password"
              label="Confirm new password"
              autoComplete="new-password"
              placeholder="Type it again"
              value={confirmPassword}
              error={fieldErrors.confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (fieldErrors.confirmPassword) setFieldErrors((prev) => ({ ...prev, confirmPassword: null }));
              }}
            />
            <button type="submit" disabled={loading} className="camp-btn camp-btn-yellow min-h-[52px] w-full text-base">
              {loading ? "Updating password..." : "Update password"}
            </button>
          </form>
        )}
      </ThemeCard>
    </ThemeCardPage>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<ThemeCardPage><p className="text-center text-sm font-bold text-[var(--ink-light)]">Loading...</p></ThemeCardPage>}>
      <ResetPasswordContent />
    </Suspense>
  );
}
