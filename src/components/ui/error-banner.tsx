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
      className={`w-full rounded-2xl border-2 px-4 py-3 flex items-start justify-between gap-3 shadow-[3px_3px_0px_rgba(0,0,0,0.45)] ${
        isWarning
          ? "bg-amber-950/90 border-amber-500 text-amber-100"
          : "bg-rose-950/90 border-rose-500 text-rose-100"
      } ${className}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <span
          className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
            isWarning ? "bg-amber-400 text-amber-950" : "bg-rose-500 text-white"
          }`}
        >
          {isWarning ? (
            <AlertTriangle className="w-3.5 h-3.5" />
          ) : (
            <AlertCircle className="w-3.5 h-3.5" />
          )}
        </span>
        <div className="min-w-0">
          {title && <p className="text-xs font-black uppercase tracking-wider">{title}</p>}
          <p className="text-xs sm:text-sm font-bold leading-snug break-words">{message}</p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="camp-btn camp-btn-white text-[11px] py-1 px-2.5 font-black text-gray-900 flex items-center gap-1"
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
            className="p-1 rounded-lg opacity-75 hover:opacity-100 hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
