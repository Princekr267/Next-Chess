import React from "react";
import { LogOut, Sparkles } from "lucide-react";
import { Crystal } from "@/components/festive/Crystal";
import { useFestiveState } from "@/components/festive/useFestiveState";
import { EvergreenEmblem } from "@/components/themes/EvergreenEmblem";
import { HearthEmblem } from "@/components/themes/HearthEmblem";
import { MidnightDialEmblem } from "@/components/themes/MidnightDialEmblem";
import { MidnightWinConfetti } from "@/components/themes/MidnightWinConfetti";
import { useTheme } from "@/components/themes/ThemeProvider";
import { THEME_VOICES } from "@/lib/themes/voice";
import { OVERLAY_Z_CLASSES } from "@/lib/overlay";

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
  isUnrated = false,
  className = "",
  isOverlay = false,
}: GameResultCardProps) {
  const { isMounted, isActive } = useFestiveState();
  const { isMounted: themeMounted, themeId } = useTheme();
  const isMidnight = themeMounted && themeId === "midnight";
  const isHearth = themeMounted && themeId === "hearth";
  const isEvergreen = themeMounted && themeId === "evergreen";
  const winterActive =
    isMounted && isActive && !isMidnight && !isHearth && !isEvergreen;

  if (!result) return null;

  const voice =
    THEME_VOICES[
      isMidnight
        ? "midnight"
        : isHearth
          ? "hearth"
          : isEvergreen
            ? "evergreen"
            : "classic"
    ];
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
        className={`absolute inset-x-4 top-1/2 -translate-y-1/2 ${OVERLAY_Z_CLASSES.overlay} camp-card-canvas p-4 text-sm font-black text-center ${resultMomentClass} animate-in zoom-in-95 duration-200 motion-reduce:animate-none ${className}`}
      >
        {isMidnight && (
          <MidnightWinConfetti
            seed={`overlay-${result}-${reason ?? "end"}`}
            active={result === "win"}
          />
        )}
        <div className="flex items-center justify-center gap-2 mb-0.5">
          {winterActive && (
            <Crystal
              seed={`result-${result}-${reason ?? "end"}`}
              depth={2}
              size={26}
              className="ice-crystal-draw text-[var(--board-sq-dark)] shrink-0"
            />
          )}
          {isMidnight && (
            <MidnightDialEmblem
              size={26}
              className="text-[var(--ink-warm-accent)]"
            />
          )}
          {isHearth && (
            <HearthEmblem
              size={26}
              className="text-[var(--ink-warm-accent)]"
            />
          )}
          {isEvergreen && (
            <EvergreenEmblem
              size={26}
              className="text-[var(--ink-warm-accent)]"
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
              <span>↺</span>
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
            {!onRematch && <span>↺</span>}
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
      {isMidnight && (
        <MidnightWinConfetti
          seed={`card-${result}-${reason ?? "end"}`}
          active={result === "win"}
        />
      )}
      <div className="flex items-center justify-center gap-2">
        {winterActive && (
          <Crystal
            seed={`result-${result}-${reason ?? "end"}`}
            depth={2}
            size={28}
            className="ice-crystal-draw text-[var(--board-sq-dark)] shrink-0"
          />
        )}
        {isMidnight && (
          <MidnightDialEmblem
            size={28}
            className="text-[var(--ink-warm-accent)]"
          />
        )}
        {isHearth && (
          <HearthEmblem
            size={28}
            className="text-[var(--ink-warm-accent)]"
          />
        )}
        {isEvergreen && (
          <EvergreenEmblem
            size={28}
            className="text-[var(--ink-warm-accent)]"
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
            <span>↺</span>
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
          {!onRematch && <span>↺</span>}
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
