import React, { useEffect } from "react";
import { LogOut, RotateCcw, Sparkles } from "lucide-react";
import { Crystal } from "@/components/festive/Crystal";
import { useFestiveState } from "@/components/festive/useFestiveState";
import { useTheme } from "@/components/themes/ThemeProvider";
import { THEME_VOICES } from "@/lib/themes/voice";
import { publishGameMoment } from "@/lib/themes/weather/thunder-events";
import { OVERLAY_Z_CLASSES } from "@/lib/overlay";
import type { UnratedReason } from "@/lib/online-room-rules";

const UNRATED_NOTES: Record<UnratedReason, string> = {
  unverified: "Ratings count once both players have verified their email.",
  too_short: "The game ended before both players had moved.",
};

interface GameResultCardProps {
  result: "win" | "loss" | "draw" | null;
  reason?: string | null;
  session: { user?: { id?: string; name?: string | null } | null } | null | undefined;
  saveStatus: "idle" | "saving" | "saved" | "error";
  onPlayAgain: () => void;
  onRematch?: () => void;
  onAnalyze?: () => void;
  onExit?: () => void;
  ratingChange?: { before: number; after: number } | null;
  isAssisted?: boolean;
  isUnrated?: boolean;
  unratedReason?: UnratedReason | null;
  className?: string;
  isOverlay?: boolean;
}

export function GameResultCard({
  result,
  reason = null,
  session,
  saveStatus,
  onPlayAgain,
  onRematch,
  onAnalyze,
  onExit,
  ratingChange = null,
  isAssisted = false,
  isUnrated: unratedRules = false,
  unratedReason = null,
  className = "",
  isOverlay = false,
}: GameResultCardProps) {
  const isUnrated = unratedRules || unratedReason !== null;
  const { isMounted, isActive } = useFestiveState();
  const { isMounted: themeMounted, themeId } = useTheme();
  const activeThemeId = themeMounted ? themeId : "classic";
  const winterActive =
    isMounted && isActive && (!themeMounted || activeThemeId === "frost");

  // Covers endings with no sound of their own, such as a clock running out.
  useEffect(() => {
    if (result) publishGameMoment();
  }, [result]);

  if (!result) return null;

  const voice = THEME_VOICES[activeThemeId];

  const resultText =
    result === "draw"
      ? voice.resultDraw
      : result === "win"
        ? voice.resultWin
        : voice.resultLoss;

  const resultMomentClass =
    result === "draw"
      ? "theme-moment-result-draw"
      : result === "win"
      ? "theme-moment-result-win"
      : "theme-moment-result-loss";

  if (isOverlay) {
    return (
      <div
        className={`absolute inset-x-4 mx-auto max-w-2xl top-1/2 -translate-y-1/2 ${OVERLAY_Z_CLASSES.overlay} camp-card-canvas p-4 text-sm font-black text-center ${resultMomentClass} animate-in zoom-in-95 duration-200 motion-reduce:animate-none ${className}`}
      >
        <div className="flex items-center justify-center gap-2 mb-0.5">
          {winterActive && (
            <Crystal
              seed={`result-${result}-${reason ?? "end"}`}
              depth={2}
              size={26}
              className="ice-crystal-draw text-[var(--board-sq-dark)] shrink-0"
            />
          )}
          <div className="text-lg font-black">{resultText}</div>
        </div>
        {(isAssisted || isUnrated) && (
          <div className="my-1 flex items-center justify-center gap-1.5 flex-wrap">
            {isUnrated && (
              <span className="camp-badge camp-badge-orange text-[10px] py-0.5 px-2.5">
                Unrated · No Elo change
              </span>
            )}
            {isAssisted && (
              <span className="camp-badge camp-badge-orange text-[10px] py-0.5 px-2.5">
                Assisted game
              </span>
            )}
          </div>
        )}
        {reason && <p className="text-xs font-bold text-amber-900/80 mb-2">{reason}</p>}
        {unratedReason && (
          <p className="text-xs font-medium text-gray-600 mb-2">{UNRATED_NOTES[unratedReason]}</p>
        )}
        {!session && (
          <p className="text-xs font-medium text-gray-600 mb-2">
            Sign in to save match results to your history.
          </p>
        )}
        {session && saveStatus === "saving" && (
          <p className="text-xs font-medium text-gray-600 mb-2">Saving match…</p>
        )}
        {session && saveStatus === "saved" && (
          <p className="text-xs font-medium text-emerald-700 mb-2">
            Saved.{ratingChange && (
              <> Rating: {ratingChange.before} →{" "}
                <span className={ratingChange.after >= ratingChange.before ? "text-emerald-700" : "text-red-600"}>
                  {ratingChange.after} ({ratingChange.after >= ratingChange.before ? "+" : ""}{ratingChange.after - ratingChange.before})
                </span>
              </>
            )}
          </p>
        )}
        {session && saveStatus === "error" && (
          <p className="text-xs font-medium text-red-600 mb-2">
            Couldn&apos;t save match — try again.
          </p>
        )}
        <div className="flex items-center justify-center gap-2 mt-3 flex-wrap">
          {onRematch && (
            <button
              type="button"
              onClick={onRematch}
              className="camp-btn camp-btn-yellow text-xs py-2 px-4 font-black flex items-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Rematch (same settings)</span>
            </button>
          )}
          <button
            type="button"
            onClick={onPlayAgain}
            className={`camp-btn ${
              onRematch ? "camp-btn-white text-gray-900" : "camp-btn-yellow"
            } text-xs py-2 px-4 font-black flex items-center gap-1.5`}
          >
            {!onRematch && <RotateCcw className="w-4 h-4" aria-hidden="true" />}
            <span>{onRematch ? "Setup Screen" : "Play Again"}</span>
          </button>
          {onAnalyze && (
            <button
              type="button"
              onClick={onAnalyze}
              className="camp-btn camp-btn-teal text-xs py-2 px-4 font-black flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Analyze game</span>
            </button>
          )}
          {onExit && (
            <button
              type="button"
              onClick={onExit}
              className="camp-btn camp-btn-slate text-xs py-2 px-4 font-black flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Exit Game</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative camp-card-canvas w-full px-4 py-3 text-sm font-black text-center ${resultMomentClass} ${className}`}
    >
      <div className="flex items-center justify-center gap-2">
        {winterActive && (
          <Crystal
            seed={`result-${result}-${reason ?? "end"}`}
            depth={2}
            size={28}
            className="ice-crystal-draw text-[var(--board-sq-dark)] shrink-0"
          />
        )}
        <div className="text-base sm:text-lg font-black">{resultText}</div>
      </div>
      {(isAssisted || isUnrated) && (
        <div className="mt-1 flex items-center justify-center gap-1.5 flex-wrap">
          {isUnrated && (
            <span className="camp-badge camp-badge-orange text-[10px] py-0.5 px-2.5">
              Unrated · No Elo change
            </span>
          )}
          {isAssisted && (
            <span className="camp-badge camp-badge-orange text-[10px] py-0.5 px-2.5">
              Assisted game
            </span>
          )}
        </div>
      )}
      {reason && <p className="text-xs font-bold text-amber-900/80 mt-0.5">{reason}</p>}
      {unratedReason && (
        <p className="text-xs font-medium text-gray-600 mt-1">{UNRATED_NOTES[unratedReason]}</p>
      )}
      {!session && (
        <p className="text-xs font-medium text-gray-600 mt-1">
          Sign in to save match results to your history.
        </p>
      )}
      {session && saveStatus === "saving" && (
        <p className="text-xs font-medium text-gray-600 mt-1">Saving match…</p>
      )}
      {session && saveStatus === "saved" && (
        <p className="text-xs font-medium text-emerald-700 mt-1">
          Saved.{ratingChange && (
            <> Rating: {ratingChange.before} →{" "}
              <span className={ratingChange.after >= ratingChange.before ? "text-emerald-700" : "text-red-600"}>
                {ratingChange.after} ({ratingChange.after >= ratingChange.before ? "+" : ""}{ratingChange.after - ratingChange.before})
              </span>
            </>
          )}
        </p>
      )}
      {session && saveStatus === "error" && (
        <p className="text-xs font-medium text-red-600 mt-1">
          Couldn&apos;t save match — try again.
        </p>
      )}

      <div className="flex items-center justify-center gap-2 mt-3 flex-wrap">
        {onRematch && (
          <button
            type="button"
            onClick={onRematch}
            className="camp-btn camp-btn-yellow text-xs py-1.5 px-3.5 font-black flex items-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Rematch (same settings)</span>
          </button>
        )}
        <button
          type="button"
          onClick={onPlayAgain}
          className={`camp-btn ${
            onRematch ? "camp-btn-white text-gray-900" : "camp-btn-yellow"
          } text-xs py-1.5 px-3.5 font-black flex items-center gap-1.5`}
        >
          {!onRematch && <RotateCcw className="w-4 h-4" aria-hidden="true" />}
          <span>{onRematch ? "Setup Screen" : "Play Again"}</span>
        </button>
        {onAnalyze && (
          <button
            type="button"
            onClick={onAnalyze}
            className="camp-btn camp-btn-teal text-xs py-1.5 px-3.5 font-black flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Analyze game</span>
          </button>
        )}
        {onExit && (
          <button
            type="button"
            onClick={onExit}
            className="camp-btn camp-btn-slate text-xs py-1.5 px-3.5 font-black flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Exit Game</span>
          </button>
        )}
      </div>
    </div>
  );
}
