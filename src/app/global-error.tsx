"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Global app error:", error);
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-screen bg-[#191007] text-amber-50 flex items-center justify-center p-4 font-sans">
        <div className="max-w-md w-full rounded-2xl bg-[#fffdfa] text-[#1c1206] border-2 border-amber-500 p-8 text-center shadow-2xl">
          <div className="text-4xl mb-3">♟</div>
          <h1 className="text-2xl font-black mb-2">Application Error</h1>
          <p className="text-sm text-gray-700 font-medium mb-6">
            A critical error occurred. Reload or try again to return to Next-Chess.
          </p>
          <button
            type="button"
            onClick={reset}
            className="rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-black text-sm px-5 py-3 border-2 border-black shadow-[2px_2px_0px_#000]"
          >
            ↺ Reload Next-Chess
          </button>
        </div>
      </body>
    </html>
  );
}
