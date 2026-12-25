"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useSound } from "@/components/audio/AudioProvider";
import { soundForMoveMeta } from "@/lib/audio/events";
import { MemoizedChessboard } from "./MemoizedChessboard";
import { PlayerCard } from "./PlayerCard";
import { SideCapturedPieces } from "./CapturedPieces";
import { buildReplayPositions, buildExportPgn, type ReplayPosition } from "@/lib/match-replay";
import { computeCaptureSummary } from "@/lib/captured";

export interface ReplayMatchData {
  id: number;
  opponentType: "local" | "bot" | "friend";
  botDifficulty: string | null;
  playerColor: "white" | "black";
  player2Name: string | null;
  result: "win" | "loss" | "draw";
  ratingBefore: number | null;
  ratingAfter: number | null;
  pgn: string | null;
  openingEco: string | null;
  openingName: string | null;
  resultReason: string | null;
  moveCount: number | null;
  createdAt: string;
}

const SPEED_OPTIONS = [
  { label: "0.5x", intervalMs: 1800 },
  { label: "1x", intervalMs: 900 },
  { label: "2x", intervalMs: 450 },
  { label: "4x", intervalMs: 220 },
] as const;

const BOARD_STYLE: React.CSSProperties = { maxWidth: "min(92vw, 560px)" };
const noopDrop = () => false;
const noopClick = () => {};

interface MovePair {
  moveNumber: number;
  white: ReplayPosition;
  black?: ReplayPosition;
}

export function MatchReplayBoard({
  match,
  playerName,
}: {
  match: ReplayMatchData;
  playerName?: string | null;
}) {
  // Compute ordered positions ONCE per match; stepping changes index only.
  const positions = useMemo(() => buildReplayPositions(match.pgn), [match.pgn]);
  const maxPly = Math.max(0, positions.length - 1);

  const [ply, setPly] = useState(0);
  const [orientation, setOrientation] = useState<"white" | "black">(match.playerColor);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(1); // 1x default (900ms)
  const [copied, setCopied] = useState(false);
  const moveListContainerRef = useRef<HTMLDivElement | null>(null);
  const activeMoveRef = useRef<HTMLButtonElement | null>(null);

  const { prefs: audioPrefs, setReplaySoundOn, playSound } = useSound();
  const safePly = Math.min(ply, maxPly);
  const currentPos = positions[safePly] ?? positions[0];

  const playPositionSound = useCallback(
    (targetPly: number, source: "step" | "auto" | "scrub") => {
      if (targetPly <= 0) return;
      if ((source === "auto" || source === "scrub") && !audioPrefs.replaySoundOn) return;
      const pos = positions[targetPly];
      if (!pos) return;
      playSound(
        soundForMoveMeta({
          flags: pos.flags,
          san: pos.san ?? undefined,
          isCheckmate: pos.isCheckmate,
          isStalemate: pos.isStalemate,
          isDraw: pos.isDraw,
          inCheck: pos.inCheck,
        }),
      );
    },
    [audioPrefs.replaySoundOn, playSound, positions],
  );

  const movePairs = useMemo<MovePair[]>(() => {
    const pairs: MovePair[] = [];
    for (let i = 1; i < positions.length; i += 2) {
      pairs.push({
        moveNumber: Math.floor((i - 1) / 2) + 1,
        white: positions[i],
        black: positions[i + 1],
      });
    }
    return pairs;
  }, [positions]);

  const squareStyles = useMemo<Record<string, React.CSSProperties>>(() => {
    if (!currentPos?.from || !currentPos?.to) return {};
    const highlight: React.CSSProperties = {
      backgroundColor: "var(--board-last-move, rgba(245, 158, 11, 0.24))",
      boxShadow: "var(--board-last-move-ring, none)",
    };
    return {
      [currentPos.from]: highlight,
      [currentPos.to]: highlight,
    };
  }, [currentPos]);

  const captureSummary = useMemo(
    () => computeCaptureSummary(currentPos.fen),
    [currentPos.fen],
  );

  // Clean interval-driven autoplay ONLY while actively playing
  useEffect(() => {
    if (!isPlaying || maxPly === 0) return;
    const intervalMs = SPEED_OPTIONS[speedIdx]?.intervalMs ?? 900;
    const id = window.setInterval(() => {
      setPly((prev) => {
        if (prev >= maxPly) {
          setIsPlaying(false);
          return prev;
        }
        const next = prev + 1;
        playPositionSound(next, "auto");
        if (next >= maxPly) {
          setIsPlaying(false);
        }
        return next;
      });
    }, intervalMs);

    return () => {
      window.clearInterval(id);
    };
  }, [isPlaying, maxPly, speedIdx, playPositionSound]);

  // Scroll ONLY inside the moves list box so stepping never scrolls the outer viewport away from the board
  useEffect(() => {
    const container = moveListContainerRef.current;
    const el = activeMoveRef.current;
    if (!container || !el) return;
    const childTop = el.offsetTop;
    const childBottom = childTop + el.offsetHeight;
    if (childTop < container.scrollTop) {
      container.scrollTop = childTop;
    } else if (childBottom > container.scrollTop + container.clientHeight) {
      container.scrollTop = childBottom - container.clientHeight;
    }
  }, [safePly]);

  const goFirst = useCallback(() => {
    setIsPlaying(false);
    setPly(0);
  }, []);

  const goPrev = useCallback(() => {
    setIsPlaying(false);
    setPly((prev) => {
      const next = Math.max(0, prev - 1);
      if (next !== prev) playPositionSound(next, "step");
      return next;
    });
  }, [playPositionSound]);

  const goNext = useCallback(() => {
    setIsPlaying(false);
    setPly((prev) => {
      const next = Math.min(maxPly, prev + 1);
      if (next !== prev) playPositionSound(next, "step");
      return next;
    });
  }, [maxPly, playPositionSound]);

  const goLast = useCallback(() => {
    setIsPlaying(false);
    setPly(maxPly);
    playPositionSound(maxPly, "step");
  }, [maxPly, playPositionSound]);

  const togglePlay = useCallback(() => {
    if (maxPly === 0) return;
    setIsPlaying((prev) => {
      if (!prev && safePly >= maxPly) {
        setPly(0);
      }
      return !prev;
    });
  }, [maxPly, safePly]);

  // Keyboard shortcuts: Left/Right, Home/End, Space
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target;
      const isSlider =
        target instanceof HTMLInputElement && target.type === "range";
      const isTextControl =
        target instanceof HTMLElement &&
        !isSlider &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (isTextControl) return;

      if (e.key === "ArrowLeft" && !isSlider) {
        e.preventDefault();
        goPrev();
      } else if (e.key === "ArrowRight" && !isSlider) {
        e.preventDefault();
        goNext();
      } else if (e.key === "Home") {
        e.preventDefault();
        goFirst();
      } else if (e.key === "End") {
        e.preventDefault();
        goLast();
      } else if (e.key === " ") {
        e.preventDefault();
        togglePlay();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [goFirst, goLast, goNext, goPrev, togglePlay]);

  const exportText = useMemo(() => {
    if (!match.pgn) return "";
    return buildExportPgn({
      pgn: match.pgn,
      result: match.result,
      playerColor: match.playerColor,
      opponentType: match.opponentType,
      botDifficulty: match.botDifficulty,
      playerName,
      player2Name: match.player2Name,
      createdAt: match.createdAt,
    });
  }, [match, playerName]);

  async function handleCopyPgn() {
    if (!exportText) return;
    try {
      await navigator.clipboard.writeText(exportText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  }

  function handleDownloadPgn() {
    if (!exportText) return;
    const blob = new Blob([exportText], { type: "application/x-chess-pgn;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `next-chess-match-${match.id}.pgn`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  const yourName = playerName || "You";
  const opponentName =
    match.player2Name ||
    (match.opponentType === "bot"
      ? `Base Bot${match.botDifficulty ? ` (${match.botDifficulty})` : ""}`
      : match.opponentType === "friend"
        ? "Friend"
        : "Opponent");

  const topColor: "white" | "black" = orientation === "white" ? "black" : "white";
  const bottomColor: "white" | "black" = orientation;
  const topName = topColor === match.playerColor ? yourName : opponentName;
  const bottomName = bottomColor === match.playerColor ? yourName : opponentName;
  const activeTurn = currentPos.fen.split(" ")[1] === "b" ? "black" : "white";

  return (
    <div className="w-full flex flex-col lg:flex-row items-center lg:items-start justify-center gap-6 lg:gap-8 overflow-x-hidden">
      {/* LEFT COLUMN: Board + Player Strips */}
      <div className="w-full max-w-[min(92vw,560px)] flex flex-col items-center gap-2.5 shrink-0 lg:sticky lg:top-4">
        <PlayerCard
          color={topColor}
          name={topName}
          isTurn={activeTurn === topColor}
          isYou={topColor === match.playerColor}
          isCompact
          inputId="replay-top-player"
          capturedSlot={
            <SideCapturedPieces summary={captureSummary} side={topColor} compact />
          }
        />

        <MemoizedChessboard
          boardId={`replay-board-${match.id}`}
          position={currentPos.fen}
          orientation={orientation}
          squareStyles={squareStyles}
          animationDurationInMs={140}
          wrapperStyle={BOARD_STYLE}
          onPieceDrop={noopDrop}
          onSquareClick={noopClick}
        />

        <PlayerCard
          color={bottomColor}
          name={bottomName}
          isTurn={activeTurn === bottomColor}
          isYou={bottomColor === match.playerColor}
          isCompact
          inputId="replay-bottom-player"
          capturedSlot={
            <SideCapturedPieces summary={captureSummary} side={bottomColor} compact />
          }
        />
      </div>

      {/* RIGHT COLUMN (and mobile beneath board): Controls + Move List */}
      <div className="w-full max-w-[min(92vw,560px)] lg:max-w-sm flex flex-col gap-4 shrink-0">
        {/* Playback Controls Card */}
        <div className="camp-card-dark rounded-2xl p-4 flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-black uppercase tracking-wider text-amber-200/80">
              Move {safePly} of {maxPly}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setReplaySoundOn(!audioPrefs.replaySoundOn)}
                aria-pressed={audioPrefs.replaySoundOn}
                aria-label={audioPrefs.replaySoundOn ? "Mute autoplay replay sound" : "Enable autoplay replay sound"}
                title="Replay autoplay/scrubber sound"
                className={`camp-btn min-h-[44px] !py-2 !px-3 !text-xs font-black inline-flex items-center gap-1.5 ${
                  audioPrefs.replaySoundOn ? "camp-btn-yellow" : "camp-btn-slate"
                }`}
              >
                {audioPrefs.replaySoundOn ? (
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>Auto Sound</span>
              </button>
              <button
                type="button"
                onClick={() => setOrientation((prev) => (prev === "white" ? "black" : "white"))}
                className="camp-btn camp-btn-slate min-h-[44px] !py-2 !px-3 !text-xs font-black inline-flex items-center gap-1.5"
                title="Flip board orientation"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Flip</span>
              </button>
            </div>
          </div>

          {/* Scrubber */}
          <div className="flex flex-col gap-1">
            <label htmlFor="replay-scrubber" className="sr-only">
              Jump to move ply
            </label>
            <input
              id="replay-scrubber"
              type="range"
              min={0}
              max={maxPly}
              value={safePly}
              onChange={(e) => {
                setIsPlaying(false);
                const next = Number(e.target.value);
                setPly(next);
                playPositionSound(next, "scrub");
              }}
              aria-label={`Move scrubber (${safePly} of ${maxPly})`}
              className="clay-range"
              style={
                { "--range-pct": `${maxPly > 0 ? (safePly / maxPly) * 100 : 0}%` } as React.CSSProperties
              }
            />
          </div>

          {/* Transport Buttons */}
          <div className="grid grid-cols-5 gap-1.5">
            <button
              type="button"
              onClick={goFirst}
              disabled={safePly === 0}
              aria-label="First move"
              title="First (Home)"
              className="camp-btn camp-btn-slate min-h-[44px] !p-2 flex items-center justify-center disabled:opacity-40"
            >
              <SkipBack className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={goPrev}
              disabled={safePly === 0}
              aria-label="Previous move"
              title="Previous (Left arrow)"
              className="camp-btn camp-btn-slate min-h-[44px] !p-2 flex items-center justify-center disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={togglePlay}
              disabled={maxPly === 0}
              aria-label={isPlaying ? "Pause replay" : "Play replay"}
              title={isPlaying ? "Pause (Space)" : "Play (Space)"}
              className="camp-btn camp-btn-yellow min-h-[44px] !p-2 flex items-center justify-center disabled:opacity-40"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Play className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={goNext}
              disabled={safePly >= maxPly}
              aria-label="Next move"
              title="Next (Right arrow)"
              className="camp-btn camp-btn-slate min-h-[44px] !p-2 flex items-center justify-center disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={goLast}
              disabled={safePly >= maxPly}
              aria-label="Last move"
              title="Last (End)"
              className="camp-btn camp-btn-slate min-h-[44px] !p-2 flex items-center justify-center disabled:opacity-40"
            >
              <SkipForward className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Speed Selector */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
              Speed
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              {SPEED_OPTIONS.map((opt, idx) => {
                const active = speedIdx === idx;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setSpeedIdx(idx)}
                    aria-pressed={active}
                    className={`camp-btn min-h-[44px] !py-1.5 !px-3 !text-xs font-black ${
                      active ? "camp-btn-yellow" : "camp-btn-slate opacity-85"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* PGN Export Buttons */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleCopyPgn}
              className="camp-btn camp-btn-slate min-h-[44px] !py-2 !px-3 !text-xs font-black flex items-center justify-center gap-1.5"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{copied ? "Copied!" : "Copy PGN"}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPgn}
              className="camp-btn camp-btn-white text-stone-900 min-h-[44px] !py-2 !px-3 !text-xs font-black flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download .pgn</span>
            </button>
          </div>
        </div>

        {/* Numbered Move List */}
        <div className="camp-card-dark rounded-2xl p-4 flex flex-col gap-2">
          <div className="flex items-center justify-between pb-1 border-b border-amber-900/30">
            <span className="text-xs font-black uppercase tracking-wider text-amber-200/80">
              Moves
            </span>
            <span className="text-[11px] font-bold text-slate-400">
              {movePairs.length} {movePairs.length === 1 ? "turn" : "turns"}
            </span>
          </div>

          <div
            ref={moveListContainerRef}
            className="relative max-h-72 overflow-y-auto pr-1 space-y-1"
          >
            {movePairs.map((pair) => {
              const whiteActive = safePly === pair.white.ply;
              const blackActive = pair.black ? safePly === pair.black.ply : false;

              return (
                <div
                  key={pair.moveNumber}
                  className="grid grid-cols-[2.25rem_1fr_1fr] items-center gap-1.5 text-xs font-mono"
                >
                  <span className="text-slate-400 font-bold text-right pr-1 tabular-nums">
                    {pair.moveNumber}.
                  </span>

                  <button
                    ref={whiteActive ? activeMoveRef : undefined}
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setPly(pair.white.ply);
                      playPositionSound(pair.white.ply, "step");
                    }}
                    aria-current={whiteActive ? "step" : undefined}
                    className={`min-h-[44px] px-2.5 rounded-xl text-left font-bold transition-transform duration-150 motion-reduce:transition-none truncate ${
                      whiteActive
                        ? "bg-amber-300 text-amber-950 font-black"
                        : "bg-[var(--surface-panel-dark)]/80 text-amber-100 hover:bg-[var(--surface-panel-dark-elevated)]"
                    }`}
                  >
                    {pair.white.san}
                  </button>

                  {pair.black ? (
                    <button
                      ref={blackActive ? activeMoveRef : undefined}
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setPly(pair.black!.ply);
                        playPositionSound(pair.black!.ply, "step");
                      }}
                      aria-current={blackActive ? "step" : undefined}
                      className={`min-h-[44px] px-2.5 rounded-xl text-left font-bold transition-transform duration-150 motion-reduce:transition-none truncate ${
                        blackActive
                          ? "bg-amber-300 text-amber-950 font-black"
                          : "bg-[var(--surface-panel-dark)]/80 text-amber-100 hover:bg-[var(--surface-panel-dark-elevated)]"
                      }`}
                    >
                      {pair.black.san}
                    </button>
                  ) : (
                    <span />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
