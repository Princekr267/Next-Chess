"use client";

import { useEffect } from "react";
import Link from "next/link";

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
    <div className="min-h-[calc(100vh-140px)] flex items-center justify-center px-4 py-12">
      <div className="camp-card-canvas max-w-md w-full p-8 text-center relative">
        <div className="absolute -top-4 left-1/2 -translate-x-1/2">
          <span className="camp-badge camp-badge-red shadow-[3px_3px_0px_#000000] text-xs px-4 py-1">
            ⚠️ BOARD INTERRUPTED
          </span>
        </div>

        <div
          className="w-16 h-16 rounded-2xl bg-rose-200 flex items-center justify-center mx-auto mt-2 mb-4 text-3xl font-black"
          style={{
            boxShadow:
              "4px 4px 10px rgba(28,18,6,0.4), inset -3px -3px 7px rgba(28,18,6,0.25), inset 3px 3px 7px rgba(255,215,140,0.4)",
          }}
        >
          ♟
        </div>

        <h1 className="text-2xl font-black text-gray-950 mb-2">
          Something Went Wrong
        </h1>
        <p className="text-gray-700 text-xs sm:text-sm font-medium leading-relaxed mb-5">
          We hit an unexpected snag while loading this page. Your saved matches and profile are safe.
        </p>

        {error.digest && (
          <p className="text-[11px] font-mono text-gray-500 mb-5">
            Reference: {error.digest}
          </p>
        )}

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={reset}
            className="camp-btn camp-btn-yellow w-full py-3 text-sm font-black"
          >
            ↺ Try Again
          </button>
          <Link
            href="/"
            className="camp-btn camp-btn-white w-full py-2.5 text-xs font-bold text-gray-800 text-center"
          >
            ← Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
