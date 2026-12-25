"use client";

import { useEffect } from "react";
import Link from "next/link";
import { RotateCcw, Unplug } from "lucide-react";
import { ThemeCard, ThemeCardPage } from "@/components/themes/forms/ThemeCard";
import { FormHeader } from "@/components/ui/form-kit";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Unhandled route error:", error);
  }, [error]);

  return (
    <ThemeCardPage>
      <ThemeCard className="text-center">
        <FormHeader icon={Unplug} title="Something went wrong">
          This page hit a problem while loading. Your saved matches and profile are safe.
        </FormHeader>
        {error.digest && (
          <p className="mb-5 font-mono text-xs text-[var(--mk-ink-soft)]">Reference: {error.digest}</p>
        )}
        <div className="flex flex-col gap-3.5">
          <button type="button" onClick={reset} className="camp-btn camp-btn-yellow min-h-[50px] w-full">
            <RotateCcw className="h-[18px] w-[18px]" aria-hidden="true" />
            Try again
          </button>
          <Link href="/" className="camp-btn camp-btn-white min-h-[46px] w-full text-sm">
            Back to home
          </Link>
        </div>
      </ThemeCard>
    </ThemeCardPage>
  );
}
