"use client";

import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { useReportProblem } from "@/components/report/ReportProblemProvider";
import { useReduceMotionPreference } from "@/components/motion/MotionProvider";

export function Footer() {
  const { data: session, isPending } = authClient.useSession();
  const isSignedIn = Boolean(session?.user);
  const { openReport } = useReportProblem();
  const { reduceMotion, toggleReduceMotion } = useReduceMotionPreference();

  return (
    <footer className="mt-auto px-6 py-8 border-t border-slate-800/80 bg-[#0f172a]">
      <div className="max-w-6xl mx-auto flex flex-col sm:flex-row justify-between items-center gap-4 text-xs font-bold text-slate-400">
        <p className="flex items-center gap-2">
          <span className="text-amber-400">♟</span>
          <span className="text-slate-300">© {new Date().getFullYear()} Next-Chess. All rights reserved.</span>
        </p>
        <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6">
          <Link href="/modes" className="hover:text-amber-300 transition-colors">
            Game Modes
          </Link>
          <Link href="/play?mode=local" className="hover:text-amber-300 transition-colors">
            Local Board
          </Link>
          <button
            type="button"
            onClick={() => openReport()}
            className="min-h-[44px] px-2 hover:text-amber-300 transition-colors cursor-pointer"
          >
            Report a problem
          </button>
          <button
            type="button"
            aria-pressed={reduceMotion}
            onClick={toggleReduceMotion}
            className="min-h-[44px] px-2 hover:text-amber-300 transition-colors cursor-pointer"
          >
            Reduce motion: {reduceMotion ? "On" : "Off"}
          </button>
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