"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { authClient } from "@/lib/auth-client";
import { useToast } from "@/components/ui/toast";
import { FieldError } from "@/components/ui/field-error";
import { validateConfirmPassword, validatePasswordField } from "@/lib/form-validation";

function ResetPasswordContent() {
  const router = useRouter();
  const toast = useToast();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const tokenError = searchParams.get("error");

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
    <div className="min-h-[calc(100vh-120px)] flex items-center justify-center px-4 py-12">
      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 350, damping: 25 }}
        className="w-full max-w-md camp-card-canvas p-7 sm:p-9 relative"
      >
        <div className="absolute -top-5 left-1/2 -translate-x-1/2">
          <span className="camp-badge camp-badge-teal shadow-[3px_3px_0px_#000000] text-xs px-4 py-1 text-white">
            🔑 NEW PASSWORD
          </span>
        </div>

        <div className="text-center mt-2 mb-7">
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-gray-950">
            Reset Password
          </h1>
          <p className="text-gray-600 text-xs sm:text-sm font-medium mt-1">
            Choose a new password for your Next-Chess account
          </p>
        </div>

        {isInvalidLink ? (
          <div className="space-y-4 text-center">
            <div className="p-4 rounded-xl border-2 border-red-500 bg-red-100/90 text-red-900 text-xs sm:text-sm font-bold">
              This password reset link is invalid or has expired.
            </div>
            <Link
              href="/forgot-password"
              className="camp-btn camp-btn-yellow w-full py-3 text-sm font-black block text-center"
            >
              Request New Reset Link
            </Link>
          </div>
        ) : (
          <>
            {error && (
              <div className="mb-5 p-3 rounded-xl border-2 border-red-500 bg-red-100/90 text-red-900 text-xs font-bold flex items-center gap-2 shadow-[2px_2px_0px_#ef4444]">
                <span className="text-base">⚠️</span>
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div>
                <label
                  htmlFor="new-password"
                  className="block text-xs font-extrabold uppercase tracking-wider text-gray-800 mb-1.5"
                >
                  New Password (min. 8 characters)
                </label>
                <div className="relative">
                  <input
                    id="new-password"
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      if (fieldErrors.newPassword) {
                        setFieldErrors((prev) => ({ ...prev, newPassword: null }));
                      }
                    }}
                    aria-invalid={!!fieldErrors.newPassword}
                    className={`w-full px-4 py-3 rounded-2xl bg-white/80 text-gray-900 font-semibold placeholder:text-gray-400 text-sm focus:outline-none focus:ring-2 transition-all pr-12 ${
                      fieldErrors.newPassword ? "ring-2 ring-rose-400" : "focus:ring-emerald-400/50"
                    }`}
                    style={{
                      boxShadow:
                        "inset 3px 3px 8px rgba(28,18,6,0.2), inset -3px -3px 8px rgba(255,220,160,0.6)",
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-900 font-bold text-xs p-1"
                    tabIndex={-1}
                  >
                    {showPassword ? "HIDE" : "SHOW"}
                  </button>
                </div>
                <FieldError message={fieldErrors.newPassword} />
              </div>

              <div>
                <label
                  htmlFor="confirm-password"
                  className="block text-xs font-extrabold uppercase tracking-wider text-gray-800 mb-1.5"
                >
                  Confirm New Password
                </label>
                <input
                  id="confirm-password"
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (fieldErrors.confirmPassword) {
                      setFieldErrors((prev) => ({ ...prev, confirmPassword: null }));
                    }
                  }}
                  aria-invalid={!!fieldErrors.confirmPassword}
                  className={`w-full px-4 py-3 rounded-2xl bg-white/80 text-gray-900 font-semibold placeholder:text-gray-400 text-sm focus:outline-none focus:ring-2 transition-all ${
                    fieldErrors.confirmPassword ? "ring-2 ring-rose-400" : "focus:ring-emerald-400/50"
                  }`}
                  style={{
                    boxShadow:
                      "inset 3px 3px 8px rgba(28,18,6,0.2), inset -3px -3px 8px rgba(255,220,160,0.6)",
                  }}
                />
                <FieldError message={fieldErrors.confirmPassword} />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="camp-btn camp-btn-teal w-full py-3.5 text-base font-black tracking-wide flex items-center justify-center gap-2"
              >
                {loading ? "Updating Password..." : "Update Password ➔"}
              </button>
            </form>
          </>
        )}
      </motion.div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="p-12 text-center text-amber-300 text-sm font-black uppercase tracking-wider">
          Loading Reset Form...
        </div>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
