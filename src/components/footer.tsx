"use client";

import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { writeFestivePreference, writeIceBoardPreference } from "@/lib/festive";
import { useFestiveState } from "@/components/festive/useFestiveState";

export function Footer() {
  const { data: session, isPending } = authClient.useSession();
  const isSignedIn = Boolean(session?.user);
  const { isMounted, isSeason, isEnabled, isIceBoardEnabled } = useFestiveState();

  return (
    <footer
      className="w-full py-5 px-4 sm:px-6 text-slate-300 text-xs sm:text-sm"
      style={{
        background: "#0f172a",
        borderTop: "1px solid rgba(255,255,255,0.06)",
      }}
    >
      <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-2 font-black tracking-tight text-amber-300">
          <span>♟</span>
          <span>NEXT-CHESS</span>
          <span className="text-slate-300 font-normal">· Real-time &amp; Bot Arena</span>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6">
          {isMounted && isSeason && (
            <>
              <button
                type="button"
                aria-pressed={isEnabled}
                onClick={() => writeFestivePreference(!isEnabled)}
                className="min-h-[44px] px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 text-slate-100 border border-slate-700 transition-colors cursor-pointer"
              >
                Winter theme: {isEnabled ? "On" : "Off"}
              </button>
              <button
                type="button"
                aria-pressed={isIceBoardEnabled}
                onClick={() => writeIceBoardPreference(!isIceBoardEnabled)}
                className="min-h-[44px] px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 text-slate-100 border border-slate-700 transition-colors cursor-pointer"
              >
                Ice board: {isIceBoardEnabled ? "On" : "Off"}
              </button>
            </>
          )}
          <Link href="/modes" className="hover:text-amber-300 transition-colors">
            Game Modes
          </Link>
          <Link href="/play?mode=local" className="hover:text-amber-300 transition-colors">
            Local Board
          </Link>
          {isSignedIn ? (
            <>
              <Link href="/friends" className="hover:text-amber-300 transition-colors">
                Friends
              </Link>
              <Link href="/profile" className="hover:text-amber-300 transition-colors">
                Profile
              </Link>
            </>
          ) : (
            !isPending && (
              <>
                <Link href="/sign-in" className="hover:text-amber-300 transition-colors">
                  Sign In
                </Link>
                <Link href="/sign-up" className="hover:text-amber-300 transition-colors">
                  Sign Up
                </Link>
              </>
            )
          )}
        </div>
      </div>
    </footer>
  );
}
