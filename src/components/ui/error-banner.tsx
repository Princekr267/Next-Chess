"use client";

import React from "react";
import { AlertCircle, AlertTriangle, RefreshCw, X } from "lucide-react";

interface ErrorBannerProps {
  title?: string;
  message: string;
  variant?: "error" | "warning";
  onRetry?: () => void;
  retryLabel?: string;
  onDismiss?: () => void;
  className?: string;
}

export function ErrorBanner({
  title,
  message,
  variant = "error",
  onRetry,
  retryLabel = "Try Again",
  onDismiss,
  className = "",
}: ErrorBannerProps) {
  const isWarning = variant === "warning";

  return (
    <div
      role="alert"
      style={{
        background: isWarning
          ? "linear-gradient(145deg, var(--surface-warn-start) 0%, var(--surface-warn-end) 100%)"
          : "linear-gradient(145deg, var(--surface-error-start) 0%, var(--surface-error-end) 100%)",
        boxShadow: "var(--clay-shadow-raised)",
      }}
      className={`clay-fade-in w-full rounded-[22px] px-4 py-3.5 flex items-start justify-between gap-3 ${
        isWarning ? "text-[var(--ink-warn)]" : "text-[var(--ink-error)]"
      } ${className}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <span
          className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
            isWarning ? "camp-badge-orange" : "camp-badge-red"
          }`}
        >
          {isWarning ? (
            <AlertTriangle className="w-3.5 h-3.5" />
          ) : (
            <AlertCircle className="w-3.5 h-3.5" />
          )}
        </span>
        <div className="min-w-0">
          {title && (
            <p className="text-[11px] font-black uppercase tracking-wider opacity-80">
              {title}
            </p>
          )}
          <p className="text-xs sm:text-sm font-bold leading-snug break-words">{message}</p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="camp-btn camp-btn-white text-[11px] py-1.5 px-3 font-black flex items-center gap-1"
          >
            <RefreshCw className="w-3 h-3" />
            <span>{retryLabel}</span>
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss error"
            className="p-1 rounded-xl opacity-70 hover:opacity-100 hover:bg-black/5 transition-all"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
